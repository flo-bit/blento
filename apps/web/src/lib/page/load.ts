/**
 * `page-load` (spec §1.1, §2.7, §3.5), staged in Blento: a site's `page.atmo` records, read
 * through the host's repository and optional index, with the read-path checks every host needs.
 *
 * - **Index first.** With `host.index`, the site and its pages come from there when both answers
 *   are `complete`; otherwise from the repository.
 * - **Cross-DID.** Records whose URI names another repository are dropped (#386 B1), from the
 *   index and the repository alike. Pages must name this site's `site/self`.
 * - **Budget and depth.** A page over `PAGE_BUDGET` or nested deeper than `MAX_DEPTH` keeps its
 *   path and title, but its sections become one fallback ("This page is too large to show"):
 *   never a partial tree.
 * - **Legacy.** No `site/self`: `{ kind: 'legacy' }` when the repository has `app.blento.*`
 *   records, else `{ kind: 'none' }`. A host that converts legacy sites (`legacy: true`) gets
 *   `legacy` for both without the extra read: it converts an empty repository to an empty page.
 * - **Deterministic.** Pages are sorted by record key; every read is recorded in `deps`.
 *
 * Plain TypeScript, no app imports: it moves to `@atmo-dev/kit/page-load` in step 5a.
 */
import {
	PAGE_BUDGET,
	withinBudget,
	type DepRecorder,
	type IndexReader,
	type PageEntry,
	type PageNode,
	type PageRepo,
	type RepoRecord
} from '@atmo-dev/kit/page';

export const SITE = 'page.atmo.site';
export const PAGE = 'page.atmo.page';
const LEGACY_PROBE = 'app.blento.page';

/** Nodes nested deeper than this make a page too large to show (spec §3.5). */
export const MAX_DEPTH = 16;

/** The fallback node a page over budget renders instead of its sections. */
export const TOO_LARGE: PageNode = {
	id: 'too-large',
	kind: 'leaf',
	fallback: { title: 'This page is too large to show' }
};

type Data = Record<string, unknown>;
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value !== '' ? value : undefined;

export interface SiteHost {
	repo: Pick<PageRepo, 'getRecord' | 'listRecords'>;
	index?: IndexReader;
	/** The host converts sites without `site/self` itself (Blento: `migrate()`). */
	legacy?: boolean;
}

export type LoadedSite =
	| {
			kind: 'site';
			site: Data;
			pages: PageEntry[];
			/** `pages` is every page of the site, not only the one asked for. */
			complete: boolean;
	  }
	| { kind: 'legacy' }
	| { kind: 'none' };

const records = (did: string, collection: string, rkey?: string) => ({
	kind: 'records' as const,
	did,
	collection,
	...(rkey ? { rkey } : {})
});

/** The DID of an AT URI. */
const repoOf = (uri: string) => /^at:\/\/([^/]+)\//.exec(uri)?.[1];

/** Only records of `did`'s own repository (spec §3.5, 5). */
export const own = <T extends { uri: string }>(did: string, list: readonly T[]): T[] =>
	list.filter((record) => repoOf(record.uri) === did);

/** How deeply nodes nest: 1 for a page of leaves. Stops counting past `MAX_DEPTH`. */
export function depth(nodes: unknown, level = 1): number {
	if (!Array.isArray(nodes) || !nodes.length) return level - 1;
	if (level > MAX_DEPTH) return level;
	let max = level;
	for (const node of nodes) {
		const children = (node as Data | null)?.children;
		if (Array.isArray(children)) max = Math.max(max, depth(children, level + 1));
		if (max > MAX_DEPTH) return max;
	}
	return max;
}

/**
 * A page record as it may be shown: over the budget or depth limit, or not a tree of nodes, only
 * its fallback. `sections` that is not a list renders nothing, as before.
 */
export function checkedPage(value: Data): Data {
	const sections = value.sections;
	if (!Array.isArray(sections)) return value;
	try {
		// Depth first: the budget's walk never sees a deep tree.
		if (depth(sections) <= MAX_DEPTH && withinBudget(value as { sections?: PageNode[] })) {
			return value;
		}
	} catch {
		// Not a tree of nodes (a null node): the fallback.
	}
	return { ...value, sections: [TOO_LARGE] };
}

const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);
const byRkey = (a: PageEntry, b: PageEntry) =>
	rkeyOf(a.uri) < rkeyOf(b.uri) ? -1 : rkeyOf(a.uri) > rkeyOf(b.uri) ? 1 : 0;

/** The site's pages among `list`: its own, naming its `site/self`, checked, sorted. */
function sitePages(did: string, list: readonly RepoRecord[]): PageEntry[] {
	const siteUri = `at://${did}/${SITE}/self`;
	return own(did, list)
		.filter((record) => (record.value as Data | null)?.site === siteUri)
		.map((record) => ({ uri: record.uri, value: checkedPage(record.value as Data) }))
		.sort(byRkey);
}

/** Every page of the site, from the repository. A failed read is recorded and gives none. */
export async function listPages(
	host: SiteHost,
	did: string,
	deps?: DepRecorder
): Promise<PageEntry[]> {
	try {
		const list = await host.repo.listRecords(did, PAGE);
		deps?.add(records(did, PAGE), 'ok');
		return sitePages(did, list);
	} catch {
		deps?.add(records(did, PAGE), 'unavailable');
		return [];
	}
}

/** One record, or undefined when it is not there or could not be read (recorded as such). */
async function getRecord(
	host: SiteHost,
	did: string,
	collection: string,
	rkey: string,
	deps?: DepRecorder
): Promise<Data | undefined> {
	try {
		const record = await host.repo.getRecord(did, collection, rkey);
		deps?.add(records(did, collection, rkey), 'ok');
		return record ? (record.value as Data) : undefined;
	} catch {
		deps?.add(records(did, collection, rkey), 'unavailable');
		return undefined;
	}
}

async function withoutSite(host: SiteHost, did: string, deps?: DepRecorder): Promise<LoadedSite> {
	if (host.legacy) return { kind: 'legacy' };
	try {
		const probe = await host.repo.listRecords(did, LEGACY_PROBE, { limit: 1 });
		deps?.add(records(did, LEGACY_PROBE), 'ok');
		return own(did, probe).length ? { kind: 'legacy' } : { kind: 'none' };
	} catch {
		deps?.add(records(did, LEGACY_PROBE), 'unavailable');
		return { kind: 'none' };
	}
}

export interface LoadSiteOptions {
	did: string;
	/** The site path asked for (normalised): `/` without navigation reads only the home page. */
	path: string;
	deps?: DepRecorder;
}

/** A site's records: `site/self` and its pages, or what it is when it has none. */
export async function loadSite(host: SiteHost, options: LoadSiteOptions): Promise<LoadedSite> {
	const { did, path, deps } = options;
	const siteUri = `at://${did}/${SITE}/self`;

	if (host.index) {
		const [sites, pages] = await Promise.all([
			host.index.listRecords(did, SITE).catch(() => null),
			host.index.listRecords(did, PAGE).catch(() => null)
		]);
		if (sites?.complete && pages?.complete) {
			// The index answered for both collections: a site and its pages, or none.
			deps?.add(records(did, SITE), 'ok');
			deps?.add(records(did, PAGE), 'ok');
			const site = own(did, sites.records).find((record) => record.uri === siteUri)?.value as
				Data | undefined;
			if (site && str(site.home)) {
				return { kind: 'site', site, pages: sitePages(did, pages.records), complete: true };
			}
			return withoutSite(host, did, deps);
		}
	}

	const site = await getRecord(host, did, SITE, 'self', deps);
	if (!site || !str(site.home)) return withoutSite(host, did, deps);
	const home = String(site.home);
	// One page is read directly; navigation or a path needs the listing.
	const direct = path === '/' && !(Array.isArray(site.navigation) && site.navigation.length);
	if (direct) {
		const value = (await getRecord(host, did, PAGE, rkeyOf(home), deps)) ?? {};
		return {
			kind: 'site',
			site,
			pages: [{ uri: home, value: checkedPage(value) }],
			complete: false
		};
	}
	return { kind: 'site', site, pages: await listPages(host, did, deps), complete: true };
}

export { PAGE_BUDGET };
