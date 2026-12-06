import { type AppBskyActorDefs } from '@atcute/bluesky';
import type { Did } from '@atcute/lexicons';
import { page } from '$app/state';
import {
	login as oauthLogin,
	logout as oauthLogout,
	signup as oauthSignup
} from '@svelte-atproto/oauth/client';
import { BSKY_API_URL, SITE } from './settings';

let cachedProfile = $state<AppBskyActorDefs.ProfileViewDetailed | null>(null);
let cachedDid = $state<Did | null>(null);

// Load profile client-side when authDid changes
$effect.root(() => {
	$effect(() => {
		const did = page.data?.authDid as Did | undefined;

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
} = {
	get profile() {
		return cachedProfile;
	},
	get isLoggedIn() {
		return !!page.data?.authDid;
	},
	get did() {
		return page.data?.authDid ?? undefined;
	}
};

/**
 * Where a completed sign-in lands. `/login` forwards a signed-in person to their own editor,
 * which is where someone signing in from the start page or the login page wants to go. From
 * anywhere else (a guestbook, an event) they come back to the page they were on.
 */
function returnTo(): string {
	const { pathname, search } = window.location;
	return pathname === '/' || pathname === '/login' ? '/login' : pathname + search;
}

/** A custom domain has no sign-in of its own: send the person to the canonical site. */
function leaveCustomDomain(): boolean {
	if (!page.data?.customDomain) return false;
	window.location.assign(`${SITE || 'https://blento.app'}/login`);
	return true;
}

export async function login(identifier: string) {
	if (leaveCustomDomain()) return;

	let handle = identifier.trim().replace(/^@/, '');
	// A bare name means a bsky.social handle.
	if (!handle.startsWith('did:') && !handle.includes('.') && handle.length > 3) {
		handle += '.bsky.social';
	}
	await oauthLogin(handle, { returnTo: returnTo() });
}

export async function signup() {
	if (leaveCustomDomain()) return;
	await oauthSignup({ returnTo: returnTo() });
}

/** Signs out, then loads the start page. Rejects when the session could not be ended. */
export const logout = () => oauthLogout();
