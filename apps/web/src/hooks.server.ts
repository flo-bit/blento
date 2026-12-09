import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { RELOGIN_COOKIE, getAuth } from '#lib/atproto/server/oauth.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { isDidBlocked } from '#lib/helpers/moderation.ts';
import { isProbePath } from '#lib/helpers/probe-paths.ts';
import { resolvePublicPage } from '#lib/helpers/public-page-cache.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { installTiming, serverTiming, startTiming } from '#lib/helpers/timing.ts';
import { useDidDocumentStore } from '#lib/atproto/did-documents.ts';

installTiming(new AsyncLocalStorage());
// DID documents are shared across isolates through KV (`#lib/atproto/did-documents.ts`).
useDidDocumentStore(() => {
	const platform = getPlatform();
	return {
		kv: platform?.env?.USER_DATA_CACHE,
		waitUntil: platform?.ctx?.waitUntil?.bind(platform.ctx)
	};
});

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
		return resolvePublicPage(event, async () => resolve(event), getPlatform());
	};

	// A session cookie from before the switch to @svelte-atproto/oauth holds a bare DID. The
	// library rejects and clears it; remember that, so the login page can say why.
	if (event.cookies.get('did')?.startsWith('did:')) {
		event.cookies.set(RELOGIN_COOKIE, '1', { path: '/', maxAge: 60 * 60 * 24 * 30 });
	}

	// The library owns the OAuth routes, the signed session cookie, restoration and revocation,
	// and fills event.locals.{ did, session, client }.
	const auth = authHandle();
	if (auth) return auth({ event, resolve: respond });

	// Sign-in is not configured (no COOKIE_SECRET): public pages still render, signed out.
	event.locals.did = event.locals.session = event.locals.client = null;
	return respond(event);
};

let warned = false;
function authHandle() {
	try {
		return getAuth().handle;
	} catch (error) {
		if (!warned) console.error('Sign-in is unavailable:', (error as Error).message);
		warned = true;
	}
}
