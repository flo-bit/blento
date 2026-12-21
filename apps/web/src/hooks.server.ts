import type { Handle } from '@sveltejs/kit/hooks';
import { building, dev } from '$app/env';
import { RELOGIN_COOKIE, getAuth } from '#lib/atproto/server/oauth.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { productPath } from '#lib/product.ts';
import { productRequest, recordProduct } from '#lib/server/product.ts';
import { isDidBlocked } from '#lib/helpers/moderation.ts';
import { isProbePath } from '#lib/helpers/probe-paths.ts';
import { isPublicPageRoute, resolvePublicPage } from '#lib/helpers/public-page-cache.ts';
import { countPageview } from '#lib/helpers/pageview.ts';
import { isInternal } from '#lib/atmo/store/internal.ts';
import { fromStore, STORE_HEADER } from '#lib/atmo/store/serve.ts';
import {
	HINT_COOKIE,
	SESSION_COOKIE,
	hasHint,
	hintChange,
	hintOptions,
	sentSession,
	sessionState
} from '#lib/atproto/session-hint.ts';
import {
	isUnderSubdomainRoot,
	onCanonical,
	siteHostname,
	subdomainRoot
} from '#lib/subdomains/host.ts';
import { SITE } from '#lib/atproto/settings.ts';
import { withStyleHashes } from '#lib/helpers/csp.ts';
import { sha256 } from '#lib/atmo/theme.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { installTiming, serverTiming, startTiming } from '#lib/helpers/timing.ts';
import { useDidDocumentStore } from '#lib/atproto/did-documents.ts';

installTiming(new AsyncLocalStorage());
// DID documents are shared across isolates through KV (`#lib/atproto/did-documents.ts`).
useDidDocumentStore(() => {
	const platform = getPlatform();
	return {
		kv: platform.env?.USER_DATA_CACHE,
		waitUntil: platform.ctx?.waitUntil?.bind(platform.ctx)
	};
});

/** Paths that belong to the canonical site only; a free subdomain sends them there. */
const CANONICAL_ONLY = /^\/(?:oauth(?:\/|-client-metadata\.json$)|login$|api\/subdomain$)/;

/** `Server-Timing` on page renders: the phases of `load` (lib/helpers/timing.ts) and SSR. */
export const handle: Handle = async (input) => {
	const { timing, result } = startTiming(() => handleRequest(input));
	const response = await result;
	const header = serverTiming(timing, performance.now() - timing.t0);
	if (!header) return response;
	try {
		response.headers.set('Server-Timing', header);
	} catch {
		// Immutable headers: the response goes out without it.
	}
	return response;
};

const handleRequest: Handle = async ({ event, resolve }) => {
	if (event.request.method === 'POST' && event.url.pathname === productPath)
		return productRequest(event.request, event.url);
	// Cheap fallback for alternate hosts/proxies that do not pass through the zone WAF.
	if (isProbePath(event.url.pathname)) {
		return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
	}
	if (
		building ||
		(event.url.pathname === '/healthz' && ['GET', 'HEAD'].includes(event.request.method))
	) {
		return resolve(event);
	}

	const respond: Parameters<Handle>[0]['resolve'] = async (event) => {
		if (isDidBlocked(event.locals.did)) {
			return new Response('Forbidden', {
				status: 403,
				headers: { 'Cache-Control': 'private, no-store' }
			});
		}
		const platform = getPlatform();
		// The page store (PAGE_STORE=1, lib/atmo/store/serve.ts): a stored copy needs no render and
		// no Cache API. A miss renders live as before and enqueues the site.
		const store = await fromStore(event, platform);
		if (store?.response) return countPageview(event, store.response, platform);
		const live = await resolvePublicPage(
			event,
			async () => {
				// A page.atmo site's theme stylesheet (lib/atmo/page.server.ts), allowed by its hash.
				const response = await resolve(event, {
					transformPageChunk: ({ html }) =>
						event.locals.themeCss
							? html.replace(
									'</head>',
									`<style data-atmo-theme>${event.locals.themeCss}</style></head>`
								)
							: html
				});
				const theme = event.locals.themeCss;
				return theme ? withStyleHashes(response, [await sha256(theme)]) : response;
			},
			platform
		);
		store?.after?.(live);
		const response = store ? marked(live, store.state) : live;
		// Counted where the page is served, so a cached copy counts too (lib/helpers/pageview.ts).
		// A render for the page store is not a view; it keeps the tag for the stored copy.
		if (isInternal(event.request)) return response;
		return countPageview(event, response, platform);
	};

	// Free subdomains (<name>.atmo.page) only serve public pages. No session is ever restored or
	// set there: sign-in, cookies and the editor stay on the canonical origin (host-only cookies).
	if (isUnderSubdomainRoot(event.url.hostname)) {
		const canonical = SITE || `https://${subdomainRoot()}`;
		if (siteHostname(event.url) === `www.${subdomainRoot()}`) {
			return redirect(onCanonical(canonical, event.url.pathname, event.url.search));
		}
		if (CANONICAL_ONLY.test(event.url.pathname)) {
			return redirect(onCanonical(canonical, '/login'));
		}
		event.locals.did = event.locals.session = event.locals.client = null;
		return respond(event);
	}

	// A public page is the same for everyone (planning/page-cache.md §7.1): it needs no session,
	// and the browser asks /api/session who is signed in. A session cookie without the `signed_in`
	// hint (one from before the hint existed) goes through once, so the hint gets set.
	// Remote functions called from such a page carry its route but need the session: only plain
	// page loads take this path.
	const cookieHeader = event.request.headers.get('cookie') ?? '';
	if (
		(event.request.method === 'GET' || event.request.method === 'HEAD') &&
		isPublicPageRoute(event) &&
		// `/[...path]` also matches the sign-in library's own routes (/oauth/…).
		!/^\/(?:_app\/|oauth)/.test(new URL(event.request.url).pathname) &&
		(!sentSession(cookieHeader) || hasHint(cookieHeader))
	) {
		event.locals.did = event.locals.session = event.locals.client = null;
		return respond(event);
	}

	// A session cookie from before the switch to @svelte-atproto/oauth holds a bare DID. The
	// library rejects and clears it; remember that, so the login page can say why.
	if (event.cookies.get(SESSION_COOKIE)?.startsWith('did:')) {
		event.cookies.set(RELOGIN_COOKIE, '1', { path: '/', maxAge: 60 * 60 * 24 * 30 });
	}

	// The library owns the OAuth routes, the signed session cookie, restoration and revocation,
	// and fills event.locals.{ did, session, client }.
	const auth = authHandle();
	if (auth) {
		// The `signed_in` hint follows the session the request ends with: set on sign-in, cleared
		// on sign-out and when the session is gone. It carries nothing secret.
		const hint = () => {
			const change = hintChange(
				cookieHeader,
				sessionState({
					did: event.locals.did,
					current: event.cookies.get(SESSION_COOKIE),
					sent: sentSession(cookieHeader)
				})
			);
			return change && { ...change, options: { ...hintOptions(!dev), maxAge: change.maxAge } };
		};
		let response: Response;
		try {
			response = await auth({ event, resolve: respond });
		} catch (error) {
			// A thrown redirect (the OAuth callback): Kit adds the jar's cookies to it. Kit refuses
			// `cookies.set` once `resolve` has finished; then the hint waits for the next request.
			const change = hint();
			if (change?.value === '1' && event.url.pathname === '/oauth/callback')
				recordProduct(event.url.origin, 'sign_in_complete');
			if (change) {
				try {
					event.cookies.set(HINT_COOKIE, change.value, change.options);
				} catch {
					// cookies_set_after_response
				}
			}
			throw error;
		}
		// A returned response: Kit has already written its cookies, and `cookies.set` would throw
		// (cookies_set_after_response). The hint goes onto the response itself.
		const change = hint();
		if (!change) return response;
		const copy = new Response(response.body, response);
		copy.headers.append(
			'Set-Cookie',
			event.cookies.serialize(HINT_COOKIE, change.value, change.options)
		);
		copy.headers.set('Cache-Control', 'private, no-store');
		return copy;
	}

	// Sign-in is not configured (no COOKIE_SECRET): public pages still render, signed out.
	event.locals.did = event.locals.session = event.locals.client = null;
	return respond(event);
};

/** `X-Atmo-Store: miss|bypass` on a live page (a hit sets `hit` itself). */
function marked(response: Response, state: string): Response {
	try {
		response.headers.set(STORE_HEADER, state);
		return response;
	} catch {
		const copy = new Response(response.body, response);
		copy.headers.set(STORE_HEADER, state);
		return copy;
	}
}

function redirect(location: URL) {
	return new Response(null, {
		status: 303,
		headers: { Location: location.href, 'Cache-Control': 'no-store' }
	});
}

let warned = false;
function authHandle() {
	try {
		return getAuth().handle;
	} catch (error) {
		if (!warned) console.error('Sign-in is unavailable:', (error as Error).message);
		warned = true;
	}
}
