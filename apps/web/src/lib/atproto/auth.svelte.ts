import { type AppBskyActorDefs } from '@atcute/bluesky';
import type { Did } from '@atcute/lexicons';
import { page } from '$app/state';
import { count } from '#lib/product.ts';
import {
	login as oauthLogin,
	logout as oauthLogout,
	signup as oauthSignup
} from '@svelte-atproto/oauth/client';
import { browser } from '$app/env';
import { BSKY_API_URL, SITE } from './settings';
import { clearHint, hasHint } from './session-hint';
import { publishReturn } from '#lib/page-editor/publish-intent.ts';

let cachedProfile = $state<AppBskyActorDefs.ProfileViewDetailed | null>(null);
let cachedDid = $state<Did | null>(null);

/**
 * Who is signed in. Public pages carry no per-visitor data (planning/page-cache.md §7.1): the app
 * routes (editor, login, event creation) pass `authDid` in their data, everywhere else the
 * browser asks `/api/session`, and only when the `signed_in` hint cookie says there is a session.
 * Until it knows, nobody is signed in; `pending` says an answer is on its way.
 */
const session = $state<{ did: Did | null; known: boolean; pending: boolean }>({
	did: null,
	known: false,
	pending: false
});

function askSession() {
	if (session.known || session.pending) return;
	if (!hasHint(document.cookie)) {
		session.known = true;
		return;
	}
	session.pending = true;
	fetch('/api/session', { headers: { accept: 'application/json' } })
		.then((res) => (res.ok ? (res.json() as Promise<{ did: Did | null }>) : { did: null }))
		.then(
			({ did }) => {
				if (!session.known) session.did = did ?? null;
			},
			() => {}
		)
		.finally(() => {
			session.known = true;
			session.pending = false;
		});
}

$effect.root(() => {
	$effect(() => {
		if (!browser) return;
		const data = page.data as { authDid?: Did | null } | undefined;
		if (data && 'authDid' in data) {
			session.did = data.authDid ?? null;
			session.known = true;
			return;
		}
		askSession();
	});

	// Load the profile client-side when the signed-in DID changes.
	$effect(() => {
		const did = session.did;

		if (!did) {
			cachedProfile = null;
			cachedDid = null;
			return;
		}

		if (did === cachedDid && cachedProfile) return;

		cachedDid = did;

		// If the current page already has this user's profile (e.g. viewing own page), use it
		if (page.data?.profile?.did === did) {
			cachedProfile = page.data.profile;
			return;
		}

		// Otherwise fetch it client-side
		import('@atcute/client').then(({ Client, simpleFetchHandler }) => {
			const client = new Client({
				handler: simpleFetchHandler({ service: BSKY_API_URL })
			});
			client
				.get('app.bsky.actor.getProfile', { params: { actor: did } })
				.then((res) => {
					if (res.ok && cachedDid === did) cachedProfile = res.data;
				})
				.catch(() => {});
		});
	});
});

export const user: {
	profile: AppBskyActorDefs.ProfileViewDetailed | null | undefined;
	isLoggedIn: boolean;
	did: Did | undefined;
	/** The browser is still asking who is signed in (the hint cookie is there). */
	pending: boolean;
} = {
	get profile() {
		return cachedProfile;
	},
	get isLoggedIn() {
		return !!session.did;
	},
	get did() {
		return session.did ?? undefined;
	},
	get pending() {
		return session.pending || (!session.known && browser && hasHint(document.cookie));
	}
};

/**
 * Where a completed sign-in lands. `/login` forwards a signed-in person to their own editor,
 * which is where someone signing in from the start page or the login page wants to go. From
 * anywhere else (a guestbook, an event) they come back to the page they were on.
 */
function returnTo(revision?: string): string {
	const { pathname, search } = window.location;
	return pathname === '/' || pathname === '/login' || pathname === '/edit/try'
		? publishReturn(revision)
		: pathname + search;
}

/** A custom domain has no sign-in of its own: send the person to the canonical site. */
function leaveCustomDomain(): boolean {
	if (!page.data?.customDomain) return false;
	window.location.assign(`${SITE || 'https://blento.app'}/login`);
	return true;
}

function signInStart() {
	const route = page.route?.id;
	if (
		page.data?.homepage ||
		route === '/(auth)/login' ||
		route === '/edit/try' ||
		route === '/[[actor=actor]]/(pages)/edit'
	)
		count('sign_in_start');
}

export async function login(identifier: string, revision?: string) {
	if (leaveCustomDomain()) return;

	let handle = identifier.trim().replace(/^@/, '');
	// A bare name means a bsky.social handle.
	if (!handle.startsWith('did:') && !handle.includes('.') && handle.length > 3) {
		handle += '.bsky.social';
	}
	signInStart();
	await oauthLogin(handle, { returnTo: returnTo(revision) });
}

export async function signup(revision?: string) {
	if (leaveCustomDomain()) return;
	signInStart();
	await oauthSignup({ returnTo: returnTo(revision) });
}

/** Signs out, then loads the start page. Rejects when the session could not be ended. */
export const logout = async () => {
	await oauthLogout();
	// The server clears it too (hooks.server.ts); this covers the page until the start page loads.
	clearHint();
	session.did = null;
};
