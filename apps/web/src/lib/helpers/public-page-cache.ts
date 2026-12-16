import { isInternal } from '#lib/atmo/store/internal.ts';
import type { RequestEvent } from '@sveltejs/kit';
import { SingleFlight } from './single-flight';
import { siteHost } from '../subdomains/host';
import { dev } from '$app/env';
import { THEME_PREVIEW } from '$app/env/private';
import { PUBLIC_HOMEPAGE } from '$app/env/public';
import { showsHomepage } from '#lib/home/route.ts';

const flight = new SingleFlight();
const publicRoutes = new Set([
	'/[[actor=actor]]/(pages)',
	'/p/[actor=actor]/[...path]',
	'/[...path]'
]);

/**
 * The routes that show a site (and atmo.page's homepage). Their HTML is the same for every
 * visitor: nothing in it depends on who is signed in (the browser asks `/api/session`), so they
 * neither restore a session (hooks.server.ts) nor separate cached copies by cookie.
 */
export function isPublicPageRoute(event: Pick<RequestEvent, 'route'>): boolean {
	return publicRoutes.has(event.route.id ?? '');
}

export function effectiveDomain(request: Request): string | undefined {
	// The same site resolution as getActor: on a subdomain the Host, never the header.
	const domain = siteHost(request)?.host;
	if (!domain) return new URL(request.url).hostname;
	// Never share a response for malformed or ambiguous forwarded domains.
	if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]+$/i.test(domain)) return;
	return domain.toLowerCase();
}

/**
 * The query string does not change a page, so it is not part of the key: `?x=1` would otherwise
 * render the page again for anyone who asks. The parameters the app reads:
 * - `og-render`: the owner's OG screenshot (`og-new.png`) must see the page as it is now. It
 *   bypasses the cache only while its value is the screenshot lease held in D1 (`ogRenderLease`),
 *   so the parameter cannot be used to force renders.
 * - `preset`: renders another preset (`page.server.ts`), only in dev or with THEME_PREVIEW=1; it
 *   bypasses there and is ignored elsewhere (the server ignores it too).
 * - `secret` (secret image card), `error`/`error_code` (sign-in): read in the browser only; the
 *   HTML is the same.
 */
export function bypassesCache(url: URL): boolean {
	return (dev || THEME_PREVIEW === '1') && url.searchParams.has('preset');
}

/**
 * True when `og-render` is the lease of a screenshot under way (`screenshot-budget.ts`). Any
 * failure counts as no lease: the request gets the cached page like any other.
 */
export async function ogRenderLease(url: URL, platform?: App.Platform): Promise<boolean> {
	const token = url.searchParams.get('og-render');
	const db = platform?.env?.DB;
	if (!token || !db) return false;
	try {
		const row = await db
			.prepare(
				"SELECT 1 AS ok FROM blento_og_budget WHERE id = 'global' AND lease_token = ? AND lease_until > ?"
			)
			.bind(token, Date.now())
			.first();
		return !!row;
	} catch {
		return false;
	}
}

export function pageCacheKey(
	event: RequestEvent,
	platform?: App.Platform,
	{ ogLease = false }: { ogLease?: boolean } = {}
): Request | undefined {
	const { request, url, route } = event;
	const accept = request.headers.get('accept')?.trim() ?? '*/*';
	// Cookies do not change these pages (`isPublicPageRoute`): signed-in visitors share the copy.
	// `locals.did` is only set here for a session without the `signed_in` hint, which goes
	// through the sign-in library once (hooks.server.ts) and may change cookies: not cached.
	if (
		request.method !== 'GET' ||
		event.locals.did ||
		event.isDataRequest ||
		event.isSubRequest ||
		event.isRemoteRequest ||
		!publicRoutes.has(route.id ?? '') ||
		bypassesCache(url) ||
		ogLease ||
		// The homepage draws the layout and style its address names: one copy per path is not enough.
		(!!url.search &&
			route.id === '/[[actor=actor]]/(pages)' &&
			showsHomepage({
				PUBLIC_HOMEPAGE,
				isEditRoute: false,
				actor: event.params?.actor,
				request
			})) ||
		// A render for the page store must be a fresh render.
		isInternal(request) ||
		['authorization', 'range', 'x-sveltekit-invalidated', 'x-sveltekit-trailing-slash'].some(
			(header) => request.headers.has(header)
		) ||
		(!accept.includes('text/html') && accept !== '*/*')
	) {
		return;
	}
	const domain = effectiveDomain(request);
	if (!domain) return;
	const key = new URL('/__blento_cache/page/v1', url.origin);
	key.searchParams.set('domain', domain);
	key.searchParams.set('path', url.pathname);
	key.searchParams.set('representation', 'html');
	// Do not serve old HTML referencing obsolete asset hashes after a code deployment.
	key.searchParams.set('version', platform?.env?.WORKER_VERSION?.id ?? 'local');
	return new Request(key);
}

export function canStorePage(response: Response): boolean {
	const control = response.headers.get('cache-control') ?? '';
	const vary = response.headers.get('vary');
	return (
		response.status === 200 &&
		response.headers.get('content-type')?.includes('text/html') === true &&
		!response.headers.has('set-cookie') &&
		/\bpublic\b/i.test(control) &&
		!/\b(private|no-store|no-cache)\b/i.test(control) &&
		(!vary || vary.toLowerCase() === 'accept-encoding')
	);
}

/**
 * Caches the HTML of public page routes, which is the same for every visitor (cookies included).
 * Authorization, data requests and all interactive routes bypass.
 */
export async function resolvePublicPage(
	event: RequestEvent,
	resolve: () => Promise<Response>,
	platform?: App.Platform
): Promise<Response> {
	const ogLease =
		event.url.searchParams.has('og-render') && (await ogRenderLease(event.url, platform));
	const key = pageCacheKey(event, platform, { ogLease });
	const cache = platform?.caches?.default;
	if (!key || !cache) {
		const response = await resolve();
		if (
			(!publicRoutes.has(event.route.id ?? '') && event.request.headers.has('cookie')) ||
			event.request.headers.has('authorization') ||
			response.headers.has('set-cookie')
		) {
			const privateResponse = new Response(response.body, response);
			privateResponse.headers.set('Cache-Control', 'private, no-store');
			return privateResponse;
		}
		return response;
	}
	try {
		const cached = await cache.match(key);
		if (cached) {
			const response = new Response(cached.body, cached);
			response.headers.set('Cache-Control', 'public, max-age=0, s-maxage=60');
			response.headers.set('X-Blento-Cache', 'HIT');
			return response;
		}
	} catch {
		return resolve();
	}

	// Concurrent misses share one render. A body stream belongs to the request that rendered it:
	// another request cannot read it (or a clone of it) on a Worker ("Cannot perform I/O on behalf
	// of a different request"). So the leader reads it once into memory, and every request gets
	// its own Response from those bytes.
	let leader = false;
	const shared = await flight.run(key.url, async () => {
		leader = true;
		const response = await resolve();
		if (!canStorePage(response)) return { response };
		const body = await response.arrayBuffer();
		const stored = new Response(body.slice(0), response);
		// Cache API does not support stale-while-revalidate. Bounded freshness: 60 seconds.
		stored.headers.set('Cache-Control', 'public, max-age=0, s-maxage=60');
		try {
			await cache.put(key, stored);
		} catch (err) {
			console.error('Public page cache write failed', err);
		}
		const { status, statusText } = response;
		return { response, body, init: { status, statusText, headers: [...response.headers] } };
	});
	// Never clone/share a Set-Cookie or private response between separate requests.
	// Those responses should not be produced by eligible public routes, but fail closed if they are.
	if (!shared.body) return privateIfCookies(leader ? shared.response : await resolve());
	const result = new Response(shared.body.slice(0), shared.init);
	result.headers.set('X-Blento-Cache', 'MISS');
	return result;
}

/** A response that sets cookies is never kept by a shared cache downstream. */
function privateIfCookies(response: Response): Response {
	if (!response.headers.has('set-cookie')) return response;
	const privateResponse = new Response(response.body, response);
	privateResponse.headers.set('Cache-Control', 'private, no-store');
	return privateResponse;
}
