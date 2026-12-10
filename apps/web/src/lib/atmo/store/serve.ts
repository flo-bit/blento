/**
 * The page store's read side (planning/page-cache.md §1, §7, §9, step 5), behind `PAGE_STORE=1`.
 *
 * A public GET of a site page is answered from KV `PAGES` when the store has a copy for it:
 * `page:<RENDER_VERSION>:<did>:<variant>:<path>`, gzip'd, with its ETag (real 304s) and the CSP
 * header rebuilt from the stored hashes. A path the site does not have gets the site's stored
 * not-found page (404). Anything else is a miss: the page renders live as before (with the Cache
 * API in front, until step 8), and the site is enqueued so the next visitor gets a stored copy.
 *
 * Never from the store: the editor, auth and API routes, data and remote-function requests, a
 * signed-in request that still restores its session, a query the page depends on (`og-render`,
 * `preset` where previews are on), the store's own renders, and blocked DIDs (checked against the
 * stored copy's `did` as well).
 */
import type { RequestEvent } from '@sveltejs/kit';
import type { D1Database, KVNamespace } from '@cloudflare/workers-types';
import { dev } from '$app/env';
import { THEME_PREVIEW } from '$app/env/private';
import { getActor } from '#lib/helpers/actor.ts';
import { claimedHandle, getDidDocument } from '#lib/atproto/did-documents.ts';
import { isDidBlocked } from '#lib/helpers/moderation.ts';
import { isPublicPageRoute } from '#lib/helpers/public-page-cache.ts';
import { PAGEVIEW_HEADER } from '#lib/helpers/pageview.ts';
import { CSP_HEADER, policyFor } from '#lib/helpers/csp.ts';
import { siteHost } from '#lib/subdomains/host.ts';
import type { ActorIdentifier } from '@atcute/lexicons';
import { isInternal } from './internal.ts';
import { safePath } from './links.ts';
import { NOT_FOUND, pageKey, type PageMetadata } from './render.ts';
import { enqueue, type RenderMessage } from './queue.ts';

export const STORE_HEADER = 'x-atmo-store';
/** The same as a live render of a site page (page.server.ts). */
export const PAGE_CACHE_CONTROL = 'public, s-maxage=60, stale-while-revalidate=600';

export type StoreState = 'hit' | 'miss' | 'bypass';

/** Which stored copy a request is for. */
export interface Target {
	did: string;
	/** `c` (atmo.page/p/<handle>) or `h:<host>` (a subdomain or custom domain). */
	variant: string;
	/** The site path: `/`, `/blog`, `/blog/<rkey>`. */
	path: string;
	/** The URL prefix of the site in this request: `/p/<actor>` or empty. */
	base: string;
	/** A custom domain, for the render message. */
	customDomain?: string;
}

export type Lookup =
	| { state: 'bypass'; reason: string }
	| { state: 'target'; target: Omit<Target, 'did'>; actor?: string };

export const isOn = (platform: App.Platform | undefined) => platform?.env?.PAGE_STORE === '1';

const SITE_ROUTES = new Set(['/[[actor=actor]]/(pages)', '/[...path]']);
const CANONICAL_ROUTE = '/p/[actor=actor]/[...path]';

/**
 * Step one, without I/O: may this request be served from the store, and which variant and path
 * would it be? The DID comes after (`resolve`).
 */
export function lookup(
	event: Pick<
		RequestEvent,
		| 'request'
		| 'url'
		| 'route'
		| 'params'
		| 'locals'
		| 'isDataRequest'
		| 'isSubRequest'
		| 'isRemoteRequest'
	>
): Lookup {
	const { request, url } = event;
	const bypass = (reason: string): Lookup => ({ state: 'bypass', reason });
	if (request.method !== 'GET' && request.method !== 'HEAD') return bypass('method');
	if (!isPublicPageRoute(event)) return bypass('route');
	if (event.isDataRequest || event.isSubRequest || event.isRemoteRequest) return bypass('data');
	// A session without the `signed_in` hint goes through the sign-in library once (hooks).
	if (event.locals.did) return bypass('session');
	if (isInternal(request)) return bypass('internal');
	if (
		['authorization', 'range', 'x-sveltekit-invalidated', 'x-sveltekit-trailing-slash'].some(
			(header) => request.headers.has(header)
		)
	) {
		return bypass('header');
	}
	const accept = request.headers.get('accept')?.trim() ?? '*/*';
	if (!accept.includes('text/html') && accept !== '*/*') return bypass('accept');
	// The query does not change a page (#383), except for these two.
	if (url.searchParams.has('og-render')) return bypass('query');
	if ((dev || THEME_PREVIEW === '1') && url.searchParams.has('preset')) return bypass('query');

	// Kit redirects `/x/` to `/x` before hooks run; a stored path never ends in a slash.
	if (url.pathname.length > 1 && url.pathname.endsWith('/')) return bypass('path');
	const site = siteHost(request);
	const routeId = event.route.id ?? '';
	if (site) {
		// `/p/<h>/…` on a site host is a redirect.
		if (!SITE_ROUTES.has(routeId)) return bypass('route');
		if (site.kind === 'subdomain' && !site.name) return bypass('host');
		if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]+$/.test(site.host))
			return bypass('host');
		const path = safePath(url.pathname);
		if (!path) return bypass('path');
		return {
			state: 'target',
			target: {
				variant: `h:${site.host}`,
				path,
				base: '',
				...(site.kind === 'custom' ? { customDomain: site.host } : {})
			}
		};
	}
	// The canonical host: sites live at /p/<actor>. `/` is the homepage, `/<handle>` a redirect.
	if (routeId !== CANONICAL_ROUTE) return bypass('route');
	const actor = event.params.actor;
	if (!actor) return bypass('route');
	const base = `/p/${actor}`;
	const raw = url.pathname;
	if (raw !== base && !raw.startsWith(`${base}/`)) return bypass('path');
	const path = safePath(raw.slice(base.length) || '/');
	if (!path) return bypass('path');
	return { state: 'target', target: { variant: 'c', path, base }, actor };
}

// --- the site's paths --------------------------------------------------------------------------

/**
 * True when `path` is no page of a site whose pages have these paths (`route()` in
 * `@atmo-dev/kit/page`): not `/`, no static path, and no `/:param` pattern with as many segments.
 * Such a path is a 404 for sure; a path a pattern matches may be an item page not stored yet.
 */
export function unknownPath(path: string, routes: string[]): boolean {
	if (path === '/') return false;
	const segments = path.split('/');
	for (const route of routes) {
		if (route === path) return false;
		if (!route.includes('/:')) continue;
		const pattern = route.split('/');
		if (pattern.length !== segments.length) continue;
		const matches = pattern.every((part, index) =>
			part.startsWith(':') ? segments[index] !== '' : part === segments[index]
		);
		if (matches) return false;
	}
	return true;
}

// --- serving -----------------------------------------------------------------------------------

type Stored = { value: ReadableStream | null; metadata: PageMetadata | null };

/** A KV read slower than this is given up: the page renders live instead. */
export const READ_TIMEOUT_MS = 1000;

async function read(kv: KVNamespace, key: string): Promise<Stored> {
	const pending = kv.getWithMetadata<PageMetadata>(key, { type: 'stream' });
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() => reject(new Error(`KV read over ${READ_TIMEOUT_MS} ms`)),
			READ_TIMEOUT_MS
		);
	});
	try {
		const result = await Promise.race([pending, timeout]);
		return { value: result.value as ReadableStream | null, metadata: result.metadata };
	} catch (error) {
		// A late answer's body is never read.
		pending
			.then((late) => (late.value as ReadableStream | null)?.cancel().catch(() => {}))
			.catch(() => {});
		throw error;
	} finally {
		clearTimeout(timer);
	}
}

/** The ETag header value of a stored copy. */
export const etagOf = (metadata: PageMetadata) => `"${metadata.etag}"`;

/** True when `If-None-Match` names this copy (weak or strong, or a list). */
export function notModified(request: Request, etag: string): boolean {
	const header = request.headers.get('if-none-match');
	if (!header) return false;
	if (header.trim() === '*') return true;
	return header
		.split(',')
		.map((value) => value.trim().replace(/^W\//, ''))
		.includes(etag);
}

/** The response for a stored copy: the headers a live render sets, the body as stored (gzip). */
export async function storedResponse(
	request: Request,
	stored: { value: ReadableStream | ArrayBuffer | null; metadata: PageMetadata },
	status: 200 | 404
): Promise<Response> {
	const { metadata } = stored;
	const headers = new Headers({
		'content-type': 'text/html',
		'x-sveltekit-page': 'true',
		// The body is always gzip; a cache in between must not hand it to a client without it.
		vary: 'Accept-Encoding',
		[STORE_HEADER]: 'hit'
	});
	// As a live render: a page sets it in `load`, a not-found page has none.
	if (status === 200) headers.set('cache-control', PAGE_CACHE_CONTROL);
	const policy = await policyFor(metadata.csp);
	// `reportOnly`: the render had only the report-only header (atmo.page today).
	headers.set(metadata.csp.reportOnly ? CSP_HEADER : 'content-security-policy', policy);
	if (status === 200) {
		headers.set('etag', etagOf(metadata));
		if (metadata.pageview) headers.set(PAGEVIEW_HEADER, metadata.pageview);
		if (notModified(request, etagOf(metadata))) {
			cancel(stored.value);
			headers.delete('content-type');
			return new Response(null, { status: 304, headers });
		}
	}
	if (request.method === 'HEAD') {
		cancel(stored.value);
		return new Response(null, { status, headers });
	}
	headers.set('content-encoding', 'gzip');
	// The body is gzip already: the runtime sends it as it is (Workers' `encodeBody: 'manual'`).
	return new Response(stored.value, { status, headers, encodeBody: 'manual' } as ResponseInit);
}

function cancel(value: ReadableStream | ArrayBuffer | null) {
	if (value && 'cancel' in value) value.cancel().catch(() => {});
}

export interface StoreResult {
	state: StoreState;
	/** On a hit: the response. */
	response?: Response;
	/** On a miss: what to do once the live render answered (enqueue the site). */
	after?: (response: Response) => void;
	reason?: string;
}

/**
 * Answers `event` from the store, or says why not. Undefined when the store is off or the route
 * shows no site page (API, editor, sign-in: never counted).
 */
export async function fromStore(
	event: Pick<
		RequestEvent,
		| 'request'
		| 'url'
		| 'route'
		| 'params'
		| 'locals'
		| 'isDataRequest'
		| 'isSubRequest'
		| 'isRemoteRequest'
	>,
	platform: App.Platform | undefined
): Promise<StoreResult | undefined> {
	if (!isOn(platform) || !isPublicPageRoute(event)) return undefined;
	const kv = platform?.env?.PAGES;
	if (!kv) return count({ state: 'bypass', reason: 'no store' });
	const found = lookup(event);
	if (found.state === 'bypass') return count({ state: 'bypass', reason: found.reason });
	const started = performance.now();
	// The DID as a live render resolves it: handle (index, DNS), subdomain or custom domain.
	let did: string | undefined;
	try {
		did = await getActor({
			request: event.request,
			paramActor: found.actor as ActorIdentifier | undefined,
			platform
		});
	} catch {
		return count({ state: 'bypass', reason: 'actor' });
	}
	// getActor refuses blocked DIDs too.
	if (!did || isDidBlocked(did)) return count({ state: 'bypass', reason: 'no site' });
	const target: Target = { ...found.target, did };

	let page: Stored;
	try {
		page = await read(kv, pageKey(did, target.variant, target.path));
	} catch (error) {
		console.error('page store read failed', error);
		return count({ state: 'bypass', reason: 'read' });
	}
	const usable = (stored: Stored) =>
		!!stored.value &&
		!!stored.metadata &&
		// The ban is checked against what the copy says it is, not only the key (§9).
		stored.metadata.did === did &&
		!isDidBlocked(stored.metadata.did) &&
		// A `c` copy has links under the address it was rendered at (`/p/<handle>`).
		(stored.metadata.base === undefined || stored.metadata.base === target.base);
	if (page.value && usable(page)) {
		const response = await storedResponse(
			event.request,
			{ value: page.value, metadata: page.metadata! },
			200
		);
		return count({ state: 'hit', response: timed(response, started) });
	}
	cancel(page.value);
	if (page.metadata && page.metadata.did !== did) {
		return count({ state: 'bypass', reason: 'foreign copy' });
	}
	if (page.metadata && page.metadata.base !== target.base) {
		// Another spelling of the site's address (`/p/<did>`, other case): rendered live. When it
		// is the handle the DID document claims now, the copies name an old one: render again.
		onBase(platform, target, found.actor);
		return count({ state: 'bypass', reason: 'base' });
	}

	// No copy of this path: the site's not-found page when the path is none of its pages.
	let notFound: Stored | undefined;
	try {
		notFound = await read(kv, pageKey(did, target.variant, NOT_FOUND));
	} catch {
		notFound = undefined;
	}
	const routes = notFound?.metadata?.routes;
	if (
		notFound?.value &&
		usable(notFound) &&
		routes &&
		target.path !== NOT_FOUND &&
		unknownPath(target.path, routes)
	) {
		const response = await storedResponse(
			event.request,
			{ value: notFound.value, metadata: notFound.metadata! },
			404
		);
		return count({ state: 'hit', response: timed(response, started), reason: '404' });
	}
	cancel(notFound?.value ?? null);
	const known = !!notFound?.metadata;
	return count({
		state: 'miss',
		after: (response) => onMiss(platform, target, known, response.status)
	});
}

function timed(response: Response, started: number): Response {
	response.headers.set('server-timing', `store;dur=${(performance.now() - started).toFixed(1)}`);
	return response;
}

// --- misses: enqueue the site ------------------------------------------------------------------

/** Isolate-local: one message per site and path in this time. */
const MISS_TTL_MS = 10 * 60_000;
const sent = new Map<string, number>();

/** The message for a miss that rendered live, or undefined when there is nothing to store. */
export function missMessage(
	target: Target,
	known: boolean,
	status: number
): RenderMessage | undefined {
	// Only a page that exists is worth a render: 404s and errors are not.
	if (status !== 200) return undefined;
	const customDomains = target.customDomain ? [target.customDomain] : undefined;
	// A stored site (its not-found copy is there) missing one page: that page only.
	if (known && target.path !== '/') {
		return { did: target.did, reason: 'miss', paths: [target.path] };
	}
	return { did: target.did, reason: 'miss', ...(customDomains ? { customDomains } : {}) };
}

function onMiss(
	platform: App.Platform | undefined,
	target: Target,
	known: boolean,
	status: number
) {
	const message = missMessage(target, known, status);
	const queue = platform?.env?.RENDER_QUEUE;
	if (!message || !queue) return;
	const key = `${message.did} ${message.paths?.[0] ?? '*'} ${target.variant}`;
	const now = Date.now();
	if ((sent.get(key) ?? 0) > now) return;
	// Once per site and path per isolate and ten minutes (the counts line has every miss).
	console.log(`page store miss ${target.did} ${target.variant} ${target.path} ${status}`);
	if (sent.size >= 1000) sent.delete(sent.keys().next().value!);
	sent.set(key, now + MISS_TTL_MS);
	const work = async () => {
		if (message.paths) return queue.send(message);
		// A whole site only when the index knows it (as `/api/render/all`): any handle on the
		// network can be asked for, and that must not fill the store.
		const index = platform?.env?.DB;
		const renderDb = platform?.env?.RENDER_DB;
		if (!index || !(await indexed(index, message.did))) return;
		if (message.customDomains || !renderDb) return queue.send(message);
		// De-duplicated with every other enqueue (`queued_at`).
		return enqueue(renderDb, queue, [message.did], 'miss');
	};
	platform?.ctx?.waitUntil?.(
		work().catch((error) => console.error('page store enqueue failed', error))
	);
}

/**
 * A `base` bypass with the handle the DID document claims now (a handle change): the site is
 * enqueued, at most once per isolate per 10 minutes and de-duplicated by `queued_at`. Other
 * spellings (`/p/<did>`, another case) never enqueue.
 */
function onBase(platform: App.Platform | undefined, target: Target, actor: string | undefined) {
	const queue = platform?.env?.RENDER_QUEUE;
	const renderDb = platform?.env?.RENDER_DB;
	if (!queue || !renderDb || !actor || target.variant !== 'c' || actor.startsWith('did:')) return;
	const key = `${target.did} base`;
	const now = Date.now();
	if ((sent.get(key) ?? 0) > now) return;
	if (sent.size >= 1000) sent.delete(sent.keys().next().value!);
	sent.set(key, now + MISS_TTL_MS);
	const work = async () => {
		const claimed = claimedHandle(await getDidDocument(target.did));
		if (claimed !== actor) return;
		console.log(`page store handle ${target.did} ${actor}`);
		await enqueue(renderDb, queue, [target.did], 'handle');
	};
	platform?.ctx?.waitUntil?.(
		work().catch((error) => console.error('page store enqueue failed', error))
	);
}

/** True when the index has Blento or `page.atmo` records of `did` (`siteDids`). */
export async function indexed(db: D1Database, did: string): Promise<boolean> {
	const tables = ['records_card', 'records_page', 'records_atmoSite'];
	const row = await db
		.prepare(
			tables.map((table) => `SELECT 1 FROM ${table} WHERE did = ?1`).join(' UNION ') + ' LIMIT 1'
		)
		.bind(did)
		.first();
	return !!row;
}

// --- counts in the logs ------------------------------------------------------------------------

const counts = { hit: 0, miss: 0, bypass: 0 };
/** Set on the first request: the clock does not run at module scope on Workers. */
let since = 0;
const LOG_EVERY_MS = 60_000;

function count(result: StoreResult): StoreResult {
	counts[result.state]++;
	const now = Date.now();
	since ||= now;
	if (now - since >= LOG_EVERY_MS) {
		console.log(
			`page store: hit=${counts.hit} miss=${counts.miss} bypass=${counts.bypass} in ${Math.round((now - since) / 1000)}s`
		);
		counts.hit = counts.miss = counts.bypass = 0;
		since = now;
	}
	return result;
}

/** Tests only. */
export function resetServeState() {
	sent.clear();
	counts.hit = counts.miss = counts.bypass = 0;
	since = 0;
}
