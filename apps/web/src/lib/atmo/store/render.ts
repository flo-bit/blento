/**
 * `renderSite(did)`: every variant and path of a site rendered into the page store
 * (planning/page-cache.md §1, §2, §9). Write side only: nothing serves from the store yet.
 *
 * - KV `PAGES`, key `page:<RENDER_VERSION>:<did>:<variant>:<path>`, value the gzip'd HTML,
 *   metadata `{ did, renderedAt, etag, csp }`. `etag` is a hash of the HTML: an unchanged copy is
 *   not written again.
 * - D1 `render_site` / `render_dep` (`schema.ts`).
 * - A render with a dependency that was read in the stored render and failed now keeps the old
 *   copy and is retried later; after a day of failures the new one is taken (§9). When the site's
 *   own records (`page.atmo.*`, `app.blento.*`) or identity cannot be read, the old copy always
 *   stays.
 */
import type { D1Database, KVNamespace } from '@cloudflare/workers-types';
import { depKey, IDENTITY, nextDue, type RecordedDep } from '@blento/sources';
import { pageCsp, type PageCsp } from '#lib/helpers/csp.ts';
import { getDidDocument, claimedHandle } from '#lib/atproto/did-documents.ts';
import { subdomainNameOf } from '#lib/subdomains/resolve.ts';
import { isUnderSubdomainRoot, subdomainsEnabled, subdomainUrl } from '#lib/subdomains/host.ts';
import { PUBLIC_DOMAIN } from '$app/env/public';
import { PAGEVIEW_HEADER } from '#lib/helpers/pageview.ts';
import { freshness } from '../deps.server.ts';
import { ensureRenderTables } from './schema.ts';
import {
	internal,
	INTERNAL_HEADER,
	RENDER_ID_HEADER,
	take,
	type RenderReport
} from './internal.ts';

/** In every key: a change of the HTML format bumps it, and the store starts cold (§9). */
export const RENDER_VERSION = 1;
/** Item pages prerendered per site, from the site's own lists (§1). */
export const MAX_ITEM_PAGES = 100;
/** After this long failing, a new render is taken even with a dependency down (§9). */
export const ACCEPT_AFTER_MS = 24 * 3600_000;
const NOT_FOUND = '!404';

export interface PageMetadata {
	did: string;
	renderedAt: number;
	etag: string;
	/** The page's own hashes; `reportOnly`: the policy goes in the report-only header. */
	csp: PageCsp & { reportOnly?: boolean };
	/** The page-view tag (`x-atmo-pageview`), counted where the copy is served. */
	pageview?: string;
}

export interface StoredPath {
	variant: string;
	path: string;
	etag: string;
}

export interface SiteRow {
	did: string;
	variants: string;
	paths: string;
	rendered_at: number | null;
	render_version: number | null;
	next_due: number;
	queued_at: number | null;
	fail_count: number;
	failing_since: number | null;
	deps_hash: string | null;
	ok_deps: string | null;
	status: string;
}

export interface Store {
	kv: KVNamespace;
	db: D1Database;
}

export const pageKey = (did: string, variant: string, path: string) =>
	`page:${RENDER_VERSION}:${did}:${variant}:${path}`;

const hex = (buffer: ArrayBuffer) =>
	Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
export const sha256 = async (text: string) =>
	hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

export async function gzip(text: string): Promise<ArrayBuffer> {
	const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
	return new Response(stream).arrayBuffer();
}

// --- variants ----------------------------------------------------------------------------------

/**
 * The addresses a site is served at (§1): `c` (atmo.page/p/<handle>), plus `h:<host>` for its
 * free subdomain and for its custom domain. `CUSTOM_DOMAINS` maps a domain to its DID only, so
 * the candidate is the site's canonical URL (`canonicalUrl`, or the legacy publication URL), as
 * `canonicalSiteUrl` does, and it counts only when the domain is bound to this DID.
 */
export async function variantsOf(
	did: string,
	options: { platform?: App.Platform; customDomains?: string[]; canonical?: string }
): Promise<string[]> {
	const out = ['c'];
	if (subdomainsEnabled()) {
		const name = await subdomainNameOf(options.platform, did).catch(() => undefined);
		if (name) out.push(`h:${new URL(subdomainUrl(name)).hostname}`);
	}
	const candidates = [...(options.customDomains ?? [])];
	try {
		if (options.canonical) candidates.push(new URL(options.canonical).hostname);
	} catch {
		// Not a URL.
	}
	const kv = options.platform?.env?.CUSTOM_DOMAINS;
	for (const host of candidates.map((entry) => entry.toLowerCase())) {
		if (isUnderSubdomainRoot(host) || host === new URL(canonicalOrigin()).hostname) continue;
		if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]+$/.test(host)) continue;
		const owner = await kv?.get(host).catch(() => null);
		if (owner === did) out.push(`h:${host}`);
	}
	return [...new Set(out)];
}

const canonicalOrigin = () => (PUBLIC_DOMAIN || 'https://atmo.page').replace(/\/$/, '');

/** The request a visitor would send for `path` of the site at `variant`. */
function requestFor(variant: string, handle: string, path: string): Request {
	const origin = canonicalOrigin();
	const page = path === NOT_FOUND ? '/__atmo-not-found' : path;
	if (variant === 'c') {
		return new Request(`${origin}/p/${handle}${page === '/' ? '' : page}`);
	}
	const host = variant.slice(2);
	if (isUnderSubdomainRoot(host)) {
		return new Request(`https://${host}${page}`);
	}
	// A custom domain reaches the Worker through the proxy with its name in a header.
	return new Request(`${origin}${page}`, { headers: { 'X-Custom-Domain': host } });
}

// --- one render --------------------------------------------------------------------------------

interface Rendered {
	variant: string;
	path: string;
	status: number;
	html?: string;
	csp?: PageCsp & { reportOnly?: boolean };
	report?: RenderReport;
	pageview?: string;
	ms: number;
}

async function renderOne(variant: string, handle: string, path: string): Promise<Rendered> {
	const renderer = internal();
	if (!renderer) throw new Error('renderSite needs the built Worker (no internal renderer)');
	const id = crypto.randomUUID();
	const request = requestFor(variant, handle, path);
	request.headers.set(INTERNAL_HEADER, renderer.token);
	request.headers.set(RENDER_ID_HEADER, id);
	request.headers.set('accept', 'text/html');
	const started = performance.now();
	const response = await renderer.render(request);
	const html = await response.text();
	const ms = Math.round(performance.now() - started);
	const report = take(id);
	// atmo.page's policy is report-only for now; the hashes are the same either way.
	const enforced = response.headers.get('content-security-policy');
	const header = enforced ?? response.headers.get('content-security-policy-report-only');
	return {
		variant,
		path,
		status: response.status,
		...(response.status === 200 || (path === NOT_FOUND && response.status === 404)
			? {
					html,
					csp: {
						...(header ? await pageCsp(header) : { scripts: [], styles: [] }),
						...(header && !enforced ? { reportOnly: true } : {})
					}
				}
			: {}),
		report,
		pageview: response.headers.get(PAGEVIEW_HEADER) ?? undefined,
		ms
	};
}

// --- the site ----------------------------------------------------------------------------------

export interface RenderSiteResult {
	did: string;
	outcome: 'stored' | 'unchanged' | 'kept' | 'gone' | 'skipped';
	/** Why a render was kept back or skipped. */
	reason?: string;
	pages: {
		variant: string;
		path: string;
		status: number;
		bytes?: number;
		gzip?: number;
		ms: number;
		written: boolean;
	}[];
	deps: number;
	nextDue: number;
	ms: number;
	writes: { kv: number; kvDeletes: number; d1: number };
}

const OWN = /^(page\.atmo\.|app\.blento\.|#identity$)/;

/** Dependencies that, when failing, keep the old copy whatever its age (§9). */
const own = (did: string, entry: RecordedDep) =>
	entry.dep.kind === 'records' && entry.dep.did === did && OWN.test(entry.dep.collection);

const shortHash = async (text: string) => (await sha256(text)).slice(0, 12);

/**
 * Renders every variant and path of `did` and stores what changed. Never throws for a failed
 * render; throws only when the store itself (KV, D1) fails, so a queue retries the message.
 */
export async function renderSite(
	did: string,
	store: Store,
	options: {
		platform?: App.Platform;
		/** Custom domains to check (each used only when `CUSTOM_DOMAINS` binds it to `did`). */
		customDomains?: string[];
		now?: () => number;
		/** Only these paths (plus `/`); default: every path of the site. */
		paths?: string[];
	} = {}
): Promise<RenderSiteResult> {
	const now = options.now ?? Date.now;
	const started = performance.now();
	const { kv, db } = store;
	const writes = { kv: 0, kvDeletes: 0, d1: 0 };
	await ensureRenderTables(db);
	const row = await db
		.prepare('SELECT * FROM render_site WHERE did = ?')
		.bind(did)
		.first<SiteRow>();
	const result = (
		outcome: RenderSiteResult['outcome'],
		rest: Partial<RenderSiteResult> = {}
	): RenderSiteResult => ({
		did,
		outcome,
		pages: [],
		deps: 0,
		nextDue: 0,
		ms: Math.round(performance.now() - started),
		writes,
		...rest
	});
	if (row && row.status !== 'ok') return result('skipped', { reason: row.status });
	// A row made by `enqueue` has no copy yet.
	const stored0 = !!row?.rendered_at;

	// The handle in `/p/<handle>`: the one the DID document claims, else the DID.
	let handle = did;
	try {
		handle = claimedHandle(await getDidDocument(did)) ?? did;
	} catch {
		// The DID itself is a valid address.
	}
	// The canonical home page first: it tells the site's other paths and its custom domain.
	const home = await renderOne('c', handle, '/');
	const variants = await variantsOf(did, { ...options, canonical: home.report?.canonical });
	const rendered: Rendered[] = [home];
	const homes = [
		home,
		...(await Promise.all(variants.slice(1).map((variant) => renderOne(variant, handle, '/'))))
	];
	rendered.push(...homes.slice(1));
	if (home.status === 404 && !stored0) return result('gone', { reason: 'no site', pages: [] });

	const base = `/p/${handle}`;
	const paths = new Set<string>();
	for (const link of home.report?.links ?? []) {
		const path = link.startsWith(base) ? link.slice(base.length) || '/' : link;
		if (path !== '/' && path.startsWith('/')) paths.add(path);
	}
	const known = row ? (JSON.parse(row.paths) as StoredPath[]) : [];
	for (const entry of known)
		if (entry.path !== '/' && entry.path !== NOT_FOUND) paths.add(entry.path);
	const wanted = options.paths
		? options.paths.filter((path) => path !== '/')
		: [...paths].slice(0, MAX_ITEM_PAGES + 20);
	const rest = await mapLimit(
		variants.flatMap((variant) => [...wanted, NOT_FOUND].map((path) => ({ variant, path }))),
		4,
		({ variant, path }) => renderOne(variant, handle, path)
	);
	rendered.push(...rest);

	// Dependencies: all pages of the site together (§2).
	const merged = new Map<string, RecordedDep>();
	for (const page of rendered) {
		for (const entry of page.report?.deps ?? []) {
			const key = depKey(entry.dep);
			const found = merged.get(key);
			if (!found) merged.set(key, { ...entry });
			else if (entry.status === 'unavailable') found.status = 'unavailable';
		}
	}
	const deps = [...merged.values()].sort((a, b) =>
		depKey(a.dep) < depKey(b.dep) ? -1 : depKey(a.dep) > depKey(b.dep) ? 1 : 0
	);
	const failed = deps.filter((entry) => entry.status === 'unavailable');
	const okBefore = new Set<string>(row?.ok_deps ? JSON.parse(row.ok_deps) : []);
	const at = now();

	// §9: may this render replace the stored one?
	const failedHashes = await Promise.all(failed.map((entry) => shortHash(depKey(entry.dep))));
	const regressed = failed.filter((_, i) => okBefore.has(failedHashes[i]));
	const ownDown = failed.some((entry) => own(did, entry));
	const failingSince = row?.failing_since ?? (failed.length ? at : null);
	const tooLong = failingSince !== null && at - failingSince >= ACCEPT_AFTER_MS;
	const homeFailed = homes.some((page) => page.status >= 500 || page.status === 0);
	const keep = stored0 && (homeFailed || ownDown || (regressed.length > 0 && !tooLong));

	const failCount = failed.length || homeFailed ? (row?.fail_count ?? 0) + 1 : 0;
	const due = nextDue(deps, { now: at, freshness, failures: Math.max(0, failCount - 1) }).getTime();

	if (keep) {
		await db
			.prepare(
				`UPDATE render_site SET next_due = ?, queued_at = NULL, fail_count = ?, failing_since = ?
				 WHERE did = ?`
			)
			.bind(due, failCount, failingSince ?? at, did)
			.run();
		writes.d1++;
		return result('kept', {
			reason: homeFailed
				? 'render failed'
				: ownDown
					? 'own records unavailable'
					: `unavailable: ${regressed.map((entry) => depKey(entry.dep)).join(', ')}`,
			pages: rendered.map(summary(false)),
			deps: deps.length,
			nextDue: due
		});
	}

	// Write the pages that changed.
	const previous = new Map(known.map((entry) => [`${entry.variant} ${entry.path}`, entry.etag]));
	const stored: StoredPath[] = [];
	const pages: RenderSiteResult['pages'] = [];
	for (const page of rendered) {
		if (page.html === undefined) {
			pages.push(summary(false)(page));
			continue;
		}
		const etag = await sha256(page.html);
		const id = `${page.variant} ${page.path}`;
		const changed = previous.get(id) !== etag || row?.render_version !== RENDER_VERSION;
		let size = 0;
		if (changed) {
			const body = await gzip(page.html);
			size = body.byteLength;
			const metadata: PageMetadata = {
				did,
				renderedAt: at,
				etag,
				csp: page.csp!,
				...(page.pageview ? { pageview: page.pageview } : {})
			};
			await kv.put(pageKey(did, page.variant, page.path), body, { metadata });
			writes.kv++;
		}
		stored.push({ variant: page.variant, path: page.path, etag });
		pages.push({ ...summary(changed)(page), ...(changed ? { gzip: size } : {}) });
	}
	// Copies of paths the site no longer has.
	const kept = new Set(stored.map((entry) => `${entry.variant} ${entry.path}`));
	for (const entry of known) {
		if (kept.has(`${entry.variant} ${entry.path}`)) continue;
		await kv.delete(pageKey(did, entry.variant, entry.path));
		writes.kvDeletes++;
	}

	// D1: the site row, and the record dependencies when they changed.
	const recordDeps = deps.filter((entry) => entry.dep.kind === 'records');
	const depsHash = await sha256(recordDeps.map((entry) => depKey(entry.dep)).join('\n'));
	const okDeps = await Promise.all(
		deps.filter((entry) => entry.status === 'ok').map((entry) => shortHash(depKey(entry.dep)))
	);
	const statements = [
		db
			.prepare(
				`INSERT INTO render_site (did, variants, paths, rendered_at, render_version, next_due,
					queued_at, fail_count, failing_since, deps_hash, ok_deps, status)
				 VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 'ok')
				 ON CONFLICT(did) DO UPDATE SET variants = excluded.variants, paths = excluded.paths,
					rendered_at = excluded.rendered_at, render_version = excluded.render_version,
					next_due = excluded.next_due, queued_at = NULL, fail_count = excluded.fail_count,
					failing_since = excluded.failing_since, deps_hash = excluded.deps_hash,
					ok_deps = excluded.ok_deps`
			)
			.bind(
				did,
				JSON.stringify(variants),
				JSON.stringify(stored),
				at,
				RENDER_VERSION,
				due,
				failCount,
				failed.length ? failingSince : null,
				depsHash,
				JSON.stringify(okDeps)
			)
	];
	if (row?.deps_hash !== depsHash) {
		statements.push(db.prepare('DELETE FROM render_dep WHERE site = ?').bind(did));
		for (const { dep } of recordDeps) {
			if (dep.kind !== 'records') continue;
			statements.push(
				db
					.prepare(
						'INSERT OR IGNORE INTO render_dep (did, collection, rkey, site) VALUES (?, ?, ?, ?)'
					)
					.bind(dep.did, dep.collection, dep.rkey ?? '', did)
			);
		}
	}
	await db.batch(statements);
	writes.d1 += statements.length;

	const changed = pages.some((page) => page.written) || writes.kvDeletes > 0;
	return result(changed ? 'stored' : 'unchanged', {
		pages,
		deps: deps.length,
		nextDue: due
	});
}

const summary =
	(written: boolean) =>
	(page: Rendered): RenderSiteResult['pages'][number] => ({
		variant: page.variant,
		path: page.path,
		status: page.status,
		...(page.html !== undefined ? { bytes: new TextEncoder().encode(page.html).length } : {}),
		ms: page.ms,
		written
	});

async function mapLimit<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>) {
	const out: R[] = new Array(items.length);
	let next = 0;
	await Promise.all(
		Array.from({ length: Math.min(limit, items.length) }, async () => {
			while (next < items.length) {
				const index = next++;
				out[index] = await run(items[index]);
			}
		})
	);
	return out;
}

export { IDENTITY, NOT_FOUND };
