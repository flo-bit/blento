/**
 * `renderSite(did)`: every variant and path of a site rendered into the page store
 * (planning/page-cache.md §1, §2, §9). The read side is `serve.ts`.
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
	NOT_FOUND_HEADER,
	RENDER_ID_HEADER,
	take,
	type RenderReport
} from './internal.ts';
import { safePath } from './links.ts';

/**
 * In every key: a change of the HTML format bumps it, and the store starts cold (§9).
 * 2: absolute asset URLs (`/_app/…`, asset-archive.ts), `base` and `routes` in the metadata.
 * 3: no theme toggle (light/dark follows the site's mode or the system), no avatar and name in
 *    the navigation.
 * 4: align narrow lists with the profile and render compact time, contact and social rows.
 * 5: render horizontal social icon groups in cards and lists.
 * 6: uploaded social icons, List typography and stronger dark-mode accent cards.
 * 7: List link icons and single captions for timer rows.
 * 8: individual List card colors.
 * 9: original List image proportions and non-destructive image framing.
 * 10: creative flow sections and shared section presentation.
 * 11: independent page sticker layers and anchors.
 * 12: combined live lists, profile alignment, Gallery and typography.
 * 13: non-destructive framing across photo surfaces and profile pictures.
 * 14: page headers, section photos and spacing, type options and phone art direction.
 * 15: native WebTile leaves with a portable store link before hydration.
 * 16: independent headers, facing Zine pages, live cards, Grain and site sharing images.
 * 17: independent card content on each side of a Split.
 * 18: remove the inline card chooser's hydration markers from Story sections.
 * 19: adaptive cards, per-card Looks, consent-gated embeds and Atmochi pets.
 * 20: the guestbook pages through its replies and opens them in the reader.
 * 21: map credits as one small expandable notice per card.
 * 22: stickers render through Kit's Sticker, with the creator's material and light.
 * 23: optional profile pictures, linked Split covers and playable audio links; WebTiles start
 *     by themselves and show the store's screenshot before they run.
 * 28: native empty sites, fitted Bluesky carousels, responsive links and updated design surfaces.
 * 29: link previews point at the page's designed share card (`lib/og`) instead of a screenshot.
 * 30: render freeform Canvas sections with drawings and positioned cards.
 * 31: link to share cards that exclude hidden sections and their backgrounds.
 * 32: List and Featured layouts for connected lists, with RSS and article images.
 * 33: Single map captions, media consent gates and distinct live card states.
 * 34: Render map snapshots, pins and expansion controls in the initial HTML.
 * 35: Standalone Text sections use the responsive page column.
 * 36: Owner controls and the per-page layout invitation in the footer.
 * 37: link to share cards with the opening Grid's responsive miniature.
 * 38: Gallery, Carousel and player miniatures, stored captions, Grid finishes and map credits.
 * 39: Links and Text miniatures, visible profile pictures and nested section visibility hints.
 * 40: Three independent builds used this version for Album and RSS first paint,
 *     Umami removal, and canonical URLs based on verified domains.
 * 41: Render all three changes together, invalidating each version 40 variant.
 * 43: Combine gated song players, article previews, YouTube channel thumbnails and
 *     page-local event snapshots, invalidating the separate version 42 builds.
 * 44: Render editorial articles and writing layouts for blog and RSS lists.
 */
// 45: combined writing layouts and generated entries in media sections.
// 46: Gallery tiles can include cards and grouped non-photo sources.
// 47: Natural Gallery frames use card-specific aspect ratios.
// 48: Full-width List cards use standalone responsive frames.
// 49: Render Margin highlights as one card inside flow sections.
export const RENDER_VERSION = 49;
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
	/**
	 * The site's URL prefix the copy was rendered under: `/p/<handle>` (or `/p/<did>`) for `c`,
	 * empty for `h:`. Its links use it, so it is served only at that address.
	 */
	base?: string;
	/**
	 * On the not-found copy: the paths of the site's pages (`/`, `/blog`, `/blog/:rkey`). A path
	 * none of them matches is a 404 for sure and gets this copy (serve.ts).
	 */
	routes?: string[];
}

/** KV refuses metadata over 1,024 bytes; `routes` are left out of a copy they do not fit. */
export const METADATA_LIMIT = 1024;

/**
 * Kit's relative asset URLs (`./_app/…`, `../_app/…`, `base: new URL("..", location)`) tie a
 * page to the depth it was rendered at. Stored copies are served at other depths too (the
 * not-found page), so a render with them is not stored (asset-archive.ts, `KIT_PATHS`).
 */
export const RELATIVE_ASSETS =
	/(?:href|src)="\.{1,2}\/(?:\.\.\/)*_app\/|new URL\("\.{1,2}(?:\/\.\.)*",\s*location\)/;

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
	/** JSON `{ <dep hash>: <first failure, ms> }`: since when each dependency fails (§9). */
	failing: string | null;
	deps_hash: string | null;
	ok_deps: string | null;
	status: string;
}

export interface Store {
	kv: KVNamespace;
	/** The render state (`render_site`, `render_dep`): `RENDER_DB`, not the index. */
	db: D1Database;
	/** For the rest of a large site's paths (`RENDERS_PER_MESSAGE`). */
	queue?: { send(body: { did: string; reason: 'continue'; paths: string[] }): Promise<unknown> };
}

/**
 * Limits for one queue message, against a Worker invocation's 1,000 subrequests and 5 s CPU.
 * Measured locally: a cold render of the heaviest home page (flo-bit.dev) makes ~150 subrequests
 * (fetches plus KV and D1), a warm one ~400 ms of Worker time (SSR 142 ms); item pages and
 * not-found pages are a few ms and 0–3 subrequests. So: at most `RENDERS_PER_MESSAGE` renders,
 * and no new one starts once the renders of this message took `RENDER_MS_PER_MESSAGE` in sum
 * (wall time, which bounds their CPU). The rest of a site's paths go into a follow-up message.
 */
export const RENDERS_PER_MESSAGE = 8;
export const RENDER_MS_PER_MESSAGE = 3000;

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
	// The reverse key the domain path writes (`domainKey`).
	const bound = await options.platform?.env?.CUSTOM_DOMAINS?.get(domainKey(did)).catch(() => null);
	if (bound) candidates.push(bound);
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

/** `CUSTOM_DOMAINS` maps a domain to its DID, and `did:<did>` back to the domain. */
export const domainKey = (did: string) => `did:${did}`;

const canonicalOrigin = () => (PUBLIC_DOMAIN || 'https://atmo.page').replace(/\/$/, '');

/**
 * The request a visitor would send for `path` of the site at `variant`. The site's not-found page
 * is `/404` of the site with `x-atmo-not-found` (honoured on internal renders only, so the site
 * may have a page at `/404` too). One segment below the site's root, because Kit writes asset
 * paths relative to the URL (`../_app/…`): the copy fits a missing path of that depth, the usual
 * case (see the report on deeper paths).
 */
function requestFor(variant: string, actor: string, path: string): Request {
	const origin = canonicalOrigin();
	const page = path === NOT_FOUND ? '/404' : path;
	const request = build(origin, variant, actor, page);
	if (path === NOT_FOUND) request.headers.set(NOT_FOUND_HEADER, '1');
	return request;
}

function build(origin: string, variant: string, actor: string, page: string): Request {
	if (variant === 'c') {
		return new Request(`${origin}/p/${actor}${page === '/' ? '' : page}`);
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
	/**
	 * `page`: this DID's page (or its not-found page). `missing`: a real 404 of this site.
	 * `failed`: a 5xx, a network failure, or no answer. `foreign`: the address showed something
	 * else: another site (a handle that names another account, a path that leaves the site) or
	 * not a site page at all. Only `page` is stored, and only its dependencies count.
	 */
	kind: 'page' | 'missing' | 'failed' | 'foreign';
	html?: string;
	csp?: PageCsp & { reportOnly?: boolean };
	report?: RenderReport;
	pageview?: string;
	/** The site's URL prefix in this render (`PageMetadata.base`). */
	base: string;
	ms: number;
}

async function renderOne(
	did: string,
	variant: string,
	actor: string,
	path: string
): Promise<Rendered> {
	const renderer = internal();
	if (!renderer) throw new Error('renderSite needs the built Worker (no internal renderer)');
	const id = crypto.randomUUID();
	const request = requestFor(variant, actor, path);
	request.headers.set(INTERNAL_HEADER, renderer.token);
	request.headers.set(RENDER_ID_HEADER, id);
	request.headers.set('accept', 'text/html');
	const started = performance.now();
	const base = variant === 'c' ? `/p/${actor}` : '';
	let response: Response;
	let html: string;
	try {
		response = await renderer.render(request);
		html = await response.text();
	} catch (error) {
		take(id);
		console.error('store render failed', did, variant, path, error);
		return {
			variant,
			path,
			status: 0,
			kind: 'failed',
			base,
			ms: Math.round(performance.now() - started)
		};
	}
	const ms = Math.round(performance.now() - started);
	const report = take(id);
	const status = response.status;
	const ours = report?.did === did;
	const kind: Rendered['kind'] =
		status >= 500 || status === 0
			? 'failed'
			: !ours
				? 'foreign'
				: status === 200 || (path === NOT_FOUND && status === 404)
					? 'page'
					: status === 404
						? 'missing'
						: 'foreign';
	if (kind !== 'page')
		return { variant, path, status, kind, report: ours ? report : undefined, base, ms };
	if (RELATIVE_ASSETS.test(html)) {
		console.error('store render has relative asset URLs; not stored', did, variant, path);
		return { variant, path, status, kind: 'failed', base, ms };
	}
	// atmo.page's policy is report-only for now; the hashes are the same either way.
	const enforced = response.headers.get('content-security-policy');
	const header = enforced ?? response.headers.get('content-security-policy-report-only');
	return {
		variant,
		path,
		status,
		kind,
		html,
		csp: {
			...(header ? await pageCsp(header) : { scripts: [], styles: [] }),
			...(header && !enforced ? { reportOnly: true } : {})
		},
		report,
		pageview: response.headers.get(PAGEVIEW_HEADER) ?? undefined,
		base,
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
		kind: Rendered['kind'];
		bytes?: number;
		gzip?: number;
		ms: number;
		written: boolean;
	}[];
	deps: number;
	nextDue: number;
	/** Paths left for a follow-up message. */
	continued: number;
	ms: number;
	writes: { kv: number; kvDeletes: number; d1: number };
}

const OWN = /^(page\.atmo\.|app\.blento\.|#identity$)/;

/** Dependencies that, when failing, keep the old copy whatever its age (§9). */
const own = (did: string, entry: RecordedDep) =>
	entry.dep.kind === 'records' && entry.dep.did === did && OWN.test(entry.dep.collection);

/** Rows per `render_dep` insert: 4 parameters each, under D1's limit of 100 per statement. */
export const DEP_ROWS = 22;

const shortHash = async (text: string) => (await sha256(text)).slice(0, 12);
/** The `failing` key for the site's home page itself (F4). */
const HOME = 'home';

const byKey = (a: RecordedDep, b: RecordedDep) =>
	depKey(a.dep) < depKey(b.dep) ? -1 : depKey(a.dep) > depKey(b.dep) ? 1 : 0;

/**
 * Renders the variants and paths of `did` and stores what changed. Never throws for a failed
 * render; throws only when the store itself (KV, D1, queue) fails, so a queue retries the
 * message.
 *
 * Without `paths`: every variant's home and not-found page, then the site's other paths, at most
 * `RENDERS_PER_MESSAGE` renders in all; the rest go to a follow-up message. With `paths`: only
 * those paths, in the variants stored before; every other stored copy stays as it is.
 */
export async function renderSite(
	did: string,
	store: Store,
	options: {
		platform?: App.Platform;
		/** Custom domains to check (each used only when `CUSTOM_DOMAINS` binds it to `did`). */
		customDomains?: string[];
		now?: () => number;
		/** Only these paths; default: the whole site. */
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
		continued: 0,
		ms: Math.round(performance.now() - started),
		writes,
		...rest
	});
	if (row && row.status !== 'ok') return result('skipped', { reason: row.status });
	// A row made by `enqueue` has no copy yet.
	const hasCopy = !!row?.rendered_at;
	const known = row ? (JSON.parse(row.paths) as StoredPath[]) : [];
	const failingBefore: Record<string, number> = row?.failing ? JSON.parse(row.failing) : {};
	const at = now();
	const partial = !!options.paths;

	// `/p/<handle>` with the handle the DID document claims, when it leads back to this DID (the
	// render says whose site it showed); else `/p/<did>`.
	let actor = did;
	try {
		actor = claimedHandle(await getDidDocument(did)) ?? did;
	} catch (error) {
		// No DID document at all (404/410: a tombstoned did:plc): the site is gone. A did:web
		// host answering 404 may be a passing misconfiguration: it renders as `/p/<did>`, and a
		// home page missing for a day makes it gone (F4).
		if ((error as { notFound?: unknown } | null)?.notFound === true && did.startsWith('did:plc:')) {
			writes.kvDeletes += await markGone(kv, db, did);
			return result('gone', { reason: 'no DID document' });
		}
		// Else the DID itself is a valid address.
	}

	// A partial render has no home render to test the handle with (N1): a page that shows another
	// site, or none, under the claimed handle is rendered again as `/p/<did>`, and so is the rest.
	const renderAs = async (variant: string, path: string) => {
		const first = await renderOne(did, variant, actor, path);
		if (
			actor === did ||
			variant !== 'c' ||
			(first.kind !== 'foreign' && first.kind !== 'missing')
		) {
			return first;
		}
		const again = await renderOne(did, variant, did, path);
		if (again.kind === 'page' || again.kind === 'missing') actor = did;
		return again;
	};

	const rendered: Rendered[] = [];
	let variants: string[];
	let homeKind: Rendered['kind'] = 'page';
	let homeLinks: string[] = [];
	let routes: string[] | undefined;
	if (!partial) {
		let home = await renderOne(did, 'c', actor, '/');
		// A handle that leads elsewhere, nowhere, or whose resolution fails (a `.well-known` that
		// errors is a 500): `/p/<did>` needs no handle.
		if (actor !== did && home.kind !== 'page') {
			actor = did;
			home = await renderOne(did, 'c', actor, '/');
		}
		homeKind = home.kind;
		homeLinks = home.report?.links ?? [];
		routes = home.report?.routes;
		variants = await variantsOf(did, { ...options, canonical: home.report?.canonical });
		rendered.push(home);
	} else {
		variants = row ? (JSON.parse(row.variants) as string[]) : ['c'];
		if (!variants.length) variants = ['c'];
	}

	// F4: the home page is not there. Nothing was stored: no site. A stored site keeps its copies
	// (the handle, the AppView or PLC may be down) until that has lasted a day; then it is gone.
	if (!partial && homeKind !== 'page') {
		if (!hasCopy)
			return result('gone', { reason: `home ${homeKind}`, pages: rendered.map(summary(false)) });
		const since = failingBefore[HOME] ?? at;
		if (homeKind === 'missing' && at - since >= ACCEPT_AFTER_MS) {
			writes.kvDeletes += await markGone(kv, db, did);
			writes.d1 += 2;
			return result('gone', {
				reason: 'home missing for a day',
				pages: rendered.map(summary(false))
			});
		}
		const failCount = (row?.fail_count ?? 0) + 1;
		const due = nextDue([{ dep: { kind: 'clock', at: '' }, status: 'unavailable' }], {
			now: at,
			freshness,
			failures: failCount - 1
		}).getTime();
		await db
			.prepare(
				'UPDATE render_site SET next_due = ?, queued_at = NULL, fail_count = ?, failing = ? WHERE did = ?'
			)
			.bind(due, failCount, JSON.stringify({ ...failingBefore, [HOME]: since }), did)
			.run();
		writes.d1++;
		return result('kept', {
			reason: `home ${homeKind}`,
			pages: rendered.map(summary(false)),
			nextDue: due
		});
	}

	// The paths to render: the home's links (only safe paths of this site) and the stored ones.
	const base = `/p/${actor}`;
	const all = new Set<string>();
	for (const link of homeLinks) {
		const href = safePath(link);
		if (!href) continue;
		const path = href === base ? '/' : href.startsWith(`${base}/`) ? href.slice(base.length) : href;
		if (path !== '/') all.add(path);
	}
	for (const entry of known) {
		if (entry.path !== '/' && entry.path !== NOT_FOUND && safePath(entry.path)) all.add(entry.path);
	}
	const wanted = partial
		? (options.paths ?? []).filter((path) => path !== '/' && path !== NOT_FOUND && safePath(path))
		: [...all].slice(0, MAX_ITEM_PAGES + 20);
	const jobs = [
		...(partial ? [] : variants.slice(1).map((variant) => ({ variant, path: '/' }))),
		...(partial ? [] : variants.map((variant) => ({ variant, path: NOT_FOUND }))),
		...wanted.flatMap((path) => variants.map((variant) => ({ variant, path })))
	];
	// Whole paths only (every variant of a path in the same message), within the limits.
	const byPath = new Map<string, { variant: string; path: string }[]>();
	for (const job of jobs) byPath.set(job.path, [...(byPath.get(job.path) ?? []), job]);
	const groups = [...byPath.values()];
	let spent = rendered.reduce((sum, page) => sum + page.ms, 0);
	let count = rendered.length;
	const rest: string[] = [];
	// Home and not-found pages of a full render always go in this message.
	const required = (group: { path: string }[]) =>
		!partial && (group[0].path === '/' || group[0].path === NOT_FOUND);
	let next = 0;
	while (next < groups.length) {
		// Up to four paths at a time, as long as they fit.
		const take: typeof groups = [];
		let size = 0;
		while (next < groups.length && take.length < 4) {
			const group = groups[next];
			const fits =
				required(group) ||
				count + size === 0 ||
				(count + size + group.length <= RENDERS_PER_MESSAGE && spent < RENDER_MS_PER_MESSAGE);
			if (!fits) break;
			take.push(group);
			size += group.length;
			next++;
		}
		if (!take.length) break;
		const done = await mapLimit(take.flat(), 4, ({ variant, path }) => renderAs(variant, path));
		rendered.push(...done);
		count += done.length;
		spent += done.reduce((sum, page) => sum + page.ms, 0);
	}
	rest.push(...groups.slice(next).map((group) => group[0].path));

	// Dependencies: every page of this site in this render (§2). Other sites' pages never count.
	const merged = new Map<string, RecordedDep>();
	for (const page of rendered) {
		if (page.kind !== 'page') continue;
		for (const entry of page.report?.deps ?? []) {
			const key = depKey(entry.dep);
			const found = merged.get(key);
			if (!found) merged.set(key, { ...entry });
			else if (entry.status === 'unavailable') found.status = 'unavailable';
		}
	}
	const deps = [...merged.values()].sort(byKey);
	const hashes = new Map(
		await Promise.all(
			deps.map(async (entry) => [entry, await shortHash(depKey(entry.dep))] as const)
		)
	);
	const failed = deps.filter((entry) => entry.status === 'unavailable');
	const okBefore = new Set<string>(row?.ok_deps ? JSON.parse(row.ok_deps) : []);

	// F3: since when each failing dependency fails. A partial render keeps the others' entries.
	const failing: Record<string, number> = {};
	if (partial) Object.assign(failing, failingBefore);
	for (const entry of deps) delete failing[hashes.get(entry)!];
	for (const entry of failed) {
		const hash = hashes.get(entry)!;
		failing[hash] = failingBefore[hash] ?? at;
	}
	delete failing[HOME];

	// §9: may this render replace the stored one? Not when an own record is down, nor when a
	// dependency that answered in the stored render fails now and has not been failing for a day.
	const regressed = failed.filter(
		(entry) =>
			okBefore.has(hashes.get(entry)!) && at - failing[hashes.get(entry)!] < ACCEPT_AFTER_MS
	);
	const ownDown = failed.some((entry) => own(did, entry));
	const pagesFailed = rendered.filter((page) => page.kind === 'failed');
	const keep = hasCopy && (ownDown || regressed.length > 0);

	const failCount = failed.length || pagesFailed.length ? (row?.fail_count ?? 0) + 1 : 0;
	let due = nextDue(
		pagesFailed.length
			? [...deps, { dep: { kind: 'clock', at: '' }, status: 'unavailable' }]
			: deps,
		{ now: at, freshness, failures: Math.max(0, failCount - 1) }
	).getTime();
	// A partial render covers only some pages: the rest may be due earlier.
	if (partial && row && row.next_due > at) due = Math.min(due, row.next_due);

	if (rest.length && store.queue) {
		await store.queue.send({ did, reason: 'continue', paths: rest });
	}

	if (keep) {
		await db
			.prepare(
				'UPDATE render_site SET next_due = ?, queued_at = NULL, fail_count = ?, failing = ? WHERE did = ?'
			)
			.bind(due, failCount, JSON.stringify(failing), did)
			.run();
		writes.d1++;
		return result('kept', {
			reason: ownDown
				? 'own records unavailable'
				: `unavailable: ${regressed.map((entry) => depKey(entry.dep)).join(', ')}`,
			pages: rendered.map(summary(false)),
			deps: deps.length,
			nextDue: due,
			continued: rest.length
		});
	}

	// Write the pages that changed. A page that failed keeps its stored copy (F1); a page this
	// render did not do keeps it too (F2, and the rest of a large site); a page that is really
	// not there any more, or that turned out to be something else, is deleted.
	const previous = new Map(known.map((entry) => [`${entry.variant} ${entry.path}`, entry]));
	const done = new Set(rendered.map((page) => `${page.variant} ${page.path}`));
	const stored: StoredPath[] = [];
	const pages: RenderSiteResult['pages'] = [];
	const removed: StoredPath[] = [];
	for (const page of rendered) {
		const id = `${page.variant} ${page.path}`;
		if (page.kind !== 'page') {
			const old = previous.get(id);
			// A partial render cannot tell a path that left the site from a handle that moved:
			// only a real 404 deletes there (N1).
			const keepOld = page.kind === 'failed' || (partial && page.kind === 'foreign');
			if (old && keepOld) stored.push(old);
			else if (old) removed.push(old);
			pages.push(summary(false)(page));
			continue;
		}
		// The not-found copy carries the site's routes: a change of them is a change of the copy.
		const pageRoutes = page.path === NOT_FOUND ? routes : undefined;
		const etag = await sha256(
			pageRoutes ? `${page.html!}\n${JSON.stringify(pageRoutes)}` : page.html!
		);
		const changed = previous.get(id)?.etag !== etag || row?.render_version !== RENDER_VERSION;
		let size = 0;
		if (changed) {
			const body = await gzip(page.html!);
			size = body.byteLength;
			const metadata: PageMetadata = {
				did,
				renderedAt: at,
				etag,
				csp: page.csp!,
				...(page.pageview ? { pageview: page.pageview } : {}),
				base: page.base
			};
			if (
				pageRoutes &&
				JSON.stringify({ ...metadata, routes: pageRoutes }).length <= METADATA_LIMIT
			)
				metadata.routes = pageRoutes;
			await kv.put(pageKey(did, page.variant, page.path), body, { metadata });
			writes.kv++;
		}
		stored.push({ variant: page.variant, path: page.path, etag });
		pages.push({ ...summary(changed)(page), ...(changed ? { gzip: size } : {}) });
	}
	const pending = new Set(rest);
	for (const entry of known) {
		const id = `${entry.variant} ${entry.path}`;
		if (done.has(id)) continue;
		// Not rendered now: kept when a partial render, a later message or a variant that is
		// still there covers it; else (a variant or path the site no longer has) deleted.
		const covered =
			variants.includes(entry.variant) &&
			(partial || pending.has(entry.path) || all.has(entry.path) || entry.path === NOT_FOUND);
		if (covered) stored.push(entry);
		else removed.push(entry);
	}
	for (const entry of removed) {
		await kv.delete(pageKey(did, entry.variant, entry.path));
		writes.kvDeletes++;
	}

	// D1: the site row, and the record dependencies when they changed. A partial render adds to
	// what the site already depends on.
	const recordDeps = deps.filter((entry) => entry.dep.kind === 'records');
	const depsHash = await sha256(recordDeps.map((entry) => depKey(entry.dep)).join('\n'));
	const okDeps = deps.filter((entry) => entry.status === 'ok').map((entry) => hashes.get(entry)!);
	const okAll = partial ? [...new Set([...okBefore, ...okDeps])] : okDeps;
	const statements = [
		db
			.prepare(
				`INSERT INTO render_site (did, variants, paths, rendered_at, render_version, next_due,
					queued_at, fail_count, failing, deps_hash, ok_deps, status)
				 VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 'ok')
				 ON CONFLICT(did) DO UPDATE SET variants = excluded.variants, paths = excluded.paths,
					rendered_at = excluded.rendered_at, render_version = excluded.render_version,
					next_due = excluded.next_due, queued_at = NULL, fail_count = excluded.fail_count,
					failing = excluded.failing, deps_hash = excluded.deps_hash,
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
				Object.keys(failing).length ? JSON.stringify(failing) : null,
				partial ? (row?.deps_hash ?? null) : depsHash,
				JSON.stringify(okAll)
			)
	];
	// Many rows per statement, within D1's 100 bound parameters (4 per row).
	const insert = (list: RecordedDep[]) => {
		const rows = list.flatMap(({ dep }) =>
			dep.kind === 'records' ? [[dep.did, dep.collection, dep.rkey ?? '', did]] : []
		);
		const out = [];
		for (let i = 0; i < rows.length; i += DEP_ROWS) {
			const chunk = rows.slice(i, i + DEP_ROWS);
			out.push(
				db
					.prepare(
						`INSERT OR IGNORE INTO render_dep (did, collection, rkey, site) VALUES ${chunk
							.map(() => '(?, ?, ?, ?)')
							.join(', ')}`
					)
					.bind(...chunk.flat())
			);
		}
		return out;
	};
	if (partial) {
		statements.push(...insert(recordDeps));
	} else if (row?.deps_hash !== depsHash) {
		statements.push(db.prepare('DELETE FROM render_dep WHERE site = ?').bind(did));
		statements.push(...insert(recordDeps));
	}
	await db.batch(statements);
	writes.d1 += statements.length;

	// The site may have gone while this render ran (the cron's `markGone`, a ban): the upsert above
	// wrote this render's paths back but left the status. Delete what it put, so a gone site is
	// never served. When `markGone` runs after this check instead, it reads these paths itself.
	const after = await db
		.prepare('SELECT status FROM render_site WHERE did = ?')
		.bind(did)
		.first<{ status: string }>();
	if (after && after.status !== 'ok') {
		writes.kvDeletes += await markGone(kv, db, did);
		return result('gone', { reason: `${after.status} during render` });
	}

	const changed = pages.some((page) => page.written) || writes.kvDeletes > 0;
	return result(changed ? 'stored' : 'unchanged', {
		pages,
		deps: deps.length,
		nextDue: due,
		continued: rest.length
	});
}

/**
 * Deletes every stored copy of `did` and marks it `gone` (§9: account deleted, deactivated or
 * taken down): not served (no keys) and not rendered again until a trigger revives it. Returns
 * how many keys were deleted.
 */
export async function markGone(kv: KVNamespace | undefined, db: D1Database, did: string) {
	await ensureRenderTables(db);
	// The status first (R1): a render that writes after this sees it on its own check and deletes
	// what it wrote; one that wrote before has its paths in the row read below. A site already
	// not `ok` (`banned`) keeps its status.
	await db
		.prepare(
			`UPDATE render_site SET status = CASE WHEN status = 'ok' THEN 'gone' ELSE status END,
			 queued_at = NULL WHERE did = ?`
		)
		.bind(did)
		.run();
	const row = await db
		.prepare('SELECT paths FROM render_site WHERE did = ?')
		.bind(did)
		.first<{ paths: string }>();
	if (!row) return 0;
	const paths = JSON.parse(row.paths) as StoredPath[];
	if (kv) for (const entry of paths) await kv.delete(pageKey(did, entry.variant, entry.path));
	await db.batch([
		db.prepare("UPDATE render_site SET paths = '[]' WHERE did = ?").bind(did),
		db.prepare('DELETE FROM render_dep WHERE site = ?').bind(did)
	]);
	return paths.length;
}

const summary =
	(written: boolean) =>
	(page: Rendered): RenderSiteResult['pages'][number] => ({
		variant: page.variant,
		path: page.path,
		status: page.status,
		kind: page.kind,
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
