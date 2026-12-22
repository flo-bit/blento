/**
 * Loads one page of a site for the `page.atmo` renderer.
 *
 * A site with `page.atmo.site/self` is read as stored. Any other site is converted on read from
 * its legacy `app.blento.*` records with `migrate()` (docs/phase-2.md). Nothing is written.
 */
import { error } from '@sveltejs/kit';
import { marked } from 'marked';
import type { Did } from '@atcute/lexicons';
import type { D1Database } from '@cloudflare/workers-types';
import { migrate, type LegacyRecord, type Todo } from '@blento/legacy-migrate';
import {
	resolveNode,
	resolveSource,
	type BoundItem,
	type KnownRecord,
	type RecordEntry,
	type ResolveContext
} from '@blento/sources';
import {
	getDetailedProfile,
	getPDS,
	getRecord,
	listRecords,
	getCDNImageBlobUrl
} from '#lib/atproto/methods.ts';
import { contrail, ensureInit, getServerClient } from '#lib/contrail/index.ts';
import { span } from '#lib/helpers/timing.ts';
import { publishedAddress } from '#lib/subdomains/canonical.ts';
import { siteAbsent, siteMissing } from './site-absence.server.ts';
import type { CacheService } from '#lib/helpers/cache.ts';
import { sanitize } from '#lib/page/sanitize.ts';
import type { PronounsRecord, WebsiteData } from '#lib/types.ts';
import {
	extractProfileData,
	formatPronouns,
	getPronounsFromPDS,
	loadAdditionalData,
	tryContrail,
	type ContrailProfile
} from './profile.server.ts';
// After the card registry (through profile.server.ts): the registry has import cycles that need it first.
import { detectPlatform, platformsData } from '#lib/cards/social/BigSocialCard/index.ts';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import {
	checkedPage,
	listPages,
	loadSite as loadPageSite,
	own,
	type SiteHost
} from '#lib/page/load.ts';
import type { IndexReader, RepoRecord } from '@atmo-dev/kit/page';
import { siteImage } from '../page/site-images.ts';
import { CDN_URL } from '#lib/atproto/settings.ts';
import { bridgeCards } from '#lib/page/bridge/cards.ts';
import { createCardRegistry } from '#lib/page/registry.ts';
import { leaves, pageSections } from '#lib/page/layout.ts';
import type { PageNode } from '@atmo-dev/kit/page';
import { stickerViews } from '#lib/page/stickers.ts';
import { photoViews } from '#lib/page/section-photo.ts';
import { layoutCode } from '#lib/page/layout-link.ts';
import { repairGrid } from './repair.ts';
import {
	itemHref,
	listOf,
	normalizePath,
	pageHref,
	route,
	sitePath,
	sitePaths,
	type PageEntry
} from '@atmo-dev/kit/page';
import { hasAdapter, loadCardData, publicationUrl } from './cards.server.ts';
import { sourceContext } from './sources.server.ts';
import {
	configuredFeed,
	gallerySources,
	photoLimit,
	feedView,
	postCarousel,
	writingLayout
} from '#lib/page/feed.ts';
import { listEntry as renderEntry, resolveFeed } from '#lib/page/resolve-feed.ts';
import {
	depRecorder,
	finish,
	identityDep,
	oldLoaderDeps,
	recordsDep,
	type DepRecorder,
	type RenderDeps
} from './deps.server.ts';
import { CardDefinitionsByType } from '#lib/cards/index.ts';
import type { Reader } from './read.server.ts';
import { siteTheme } from './theme.ts';
import { shareCard, shareImageUrl, shareProfile } from '#lib/og/share.ts';
import { blobRef, type ShareSource } from '#lib/og/read.ts';
import { photoLeaf } from '#lib/page-blocks/story/story.ts';
import { readHeader } from '#lib/page/header.ts';
import type {
	AtmoView,
	DocumentData,
	Leaf,
	FeedEvents,
	ListEntry,
	NavItem,
	ViewNode
} from '#lib/page/types.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value !== '' ? value : undefined;
const typeOf = (value: unknown) => str(obj(value).$type);

const SITE = 'page.atmo.site';
const PUBLICATION = 'site.standard.publication';
const PAGE = 'page.atmo.page';
const DOCUMENT = 'site.standard.document';

/** The records of one site, as `loadView` renders them. */
export interface Loaded {
	site: Data;
	pages: PageEntry[];
	migrated: boolean;
	todo: Todo[];
	/** Records read for the site that sources may name again (the legacy page, publication). */
	known: KnownRecord[];
	/** `pages` is every page of the site (read from the index), not only the one served. */
	complete?: boolean;
}

// ---------------------------------------------------------------------------------------------
// Records

type Entry = { uri: string; cid?: string; value: Data };

/**
 * Every record of one indexed collection of `actor` (`contrail.config.ts`), or null when the index
 * could not answer. With `actor`, Contrail first reads a (DID, collection) it has not backfilled
 * yet from the PDS (its read-through, at most 3 s, once per DID and index generation); every later
 * call is D1 only.
 */
async function indexed(
	db: D1Database,
	actor: Did,
	name: string,
	filter: Record<string, string> = {}
): Promise<Entry[] | null> {
	return tryContrail(`${name}.listRecords`, async () => {
		const client = getServerClient(db);
		const out: Entry[] = [];
		let cursor: string | undefined;
		do {
			const res = await (client as any).get(`app.blento.${name}.listRecords`, {
				params: { actor, limit: 200, cursor, ...filter }
			});
			if (!res.ok) return null;
			for (const record of res.data.records) {
				out.push({ uri: record.uri, cid: record.cid, value: record.value });
			}
			cursor = res.data.cursor;
		} while (cursor && out.length < 2000);
		return out;
	});
}

/**
 * `site.standard.publication/blento.self` as the index has it (a Contrail profile collection, so
 * the index's `getProfile` reads it): the record, none when the index found none on the PDS (a
 * not-found it remembers for a day), or undefined when the index cannot tell (then the PDS is
 * asked, as before). An edit made outside Blento shows after the index ingests it (about 5 min);
 * Blento's own writes are indexed at once (`contrail.notify`).
 */
async function indexedPublication(db: D1Database, did: Did): Promise<Entry[] | undefined> {
	const uri = `at://${did}/${PUBLICATION}/blento.self`;
	try {
		const [row, miss] = await Promise.all([
			db
				.prepare('SELECT uri, cid, record FROM records_publication WHERE uri = ?')
				.bind(uri)
				.first<{ uri: string; cid: string | null; record: string | null }>(),
			db
				.prepare('SELECT value FROM _contrail_meta WHERE key = ?')
				.bind(`profile-miss:${uri}`)
				.first<{ value: string }>()
		]);
		if (row?.record) {
			return [{ uri: row.uri, cid: row.cid ?? undefined, value: JSON.parse(row.record) as Data }];
		}
		// A not-found is remembered for a day, a failed read for an hour: only the first counts.
		if (miss && Number(miss.value) > Date.now() + 3_600_000) return [];
	} catch {
		// The index cannot tell.
	}
	return undefined;
}

const fromPds = (did: Did, collection: `${string}.${string}.${string}`, deps?: DepRecorder) =>
	listRecords({ did, collection, limit: 0 })
		.then((records) => {
			deps?.add(recordsDep(did, collection), 'ok');
			return records as unknown as Entry[];
		})
		.catch(() => {
			deps?.add(recordsDep(did, collection), 'unavailable');
			return [] as Entry[];
		});

/** A failed read that means "there is no such record", not "could not read". */
const notFound = (cause: unknown) =>
	/could not locate record|RecordNotFound|record not found/i.test(
		String((cause as Error)?.message)
	);

/**
 * The legacy records of a repository: from the index when there is one, else from the PDS. With
 * `read` (the editor), from the PDS through it, and a failed read throws instead of counting as
 * no records.
 */
export async function legacyRecords(
	did: Did,
	db: D1Database | undefined,
	read?: Reader,
	deps?: DepRecorder
) {
	const names = ['card', 'section', 'node', 'page'] as const;
	const lists = db && !read ? await Promise.all(names.map((name) => indexed(db, did, name))) : null;
	if (lists && lists[0]) {
		names.forEach((name, i) =>
			deps?.add(recordsDep(did, `app.blento.${name}`), lists[i] ? 'ok' : 'unavailable')
		);
	}
	const [cards, sections, nodes, pages] =
		lists && lists[0]
			? lists.map((list) => list ?? [])
			: await Promise.all(
					names.map((name) =>
						read ? read.list(`app.blento.${name}`) : fromPds(did, `app.blento.${name}`, deps)
					)
				);
	// Older sites keep their settings in the publication record.
	const publication = async (): Promise<Entry[]> => {
		if (read) {
			const record = await read.get(PUBLICATION, 'blento.self');
			return record ? [record] : [];
		}
		const dep = recordsDep(did, PUBLICATION, 'blento.self');
		const known = db ? await indexedPublication(db, did) : undefined;
		if (known) {
			deps?.add(dep, 'ok');
			return known;
		}
		return getRecord({ did, collection: PUBLICATION, rkey: 'blento.self' })
			.then((record) => {
				deps?.add(dep, 'ok');
				return [record as Entry];
			})
			.catch((cause) => {
				deps?.add(dep, notFound(cause) ? 'ok' : 'unavailable');
				return [] as Entry[];
			});
	};
	const publications = pages.some((record) => record.uri.endsWith('/blento.self'))
		? []
		: await publication();
	// Only this repository's records (#386 B1): an index or PDS may list another DID's.
	return {
		did,
		cards: own(did, cards),
		sections: own(did, sections),
		nodes: own(did, nodes),
		pages: own(did, pages),
		publications: own(did, publications)
	} satisfies {
		did: string;
		[key: string]: LegacyRecord[] | string;
	};
}

/** Index databases seen to hold every `page.atmo` record (per isolate). */
const bootstrapped = new WeakSet<D1Database>();

/**
 * Whether the index holds `did`'s `page.atmo` records, so that "none there" means none:
 * - the index generation was loaded from an Alluvium export that included `page.atmo.site` and
 *   `page.atmo.page` (the 5-minute ingest keeps it current from there), or
 * - Contrail's read-through of both collections for this DID completed (`backfills`).
 */
async function indexHolds(db: D1Database, did: Did): Promise<boolean> {
	if (bootstrapped.has(db)) return true;
	const row = await db
		.prepare(
			`SELECT (SELECT value FROM _contrail_meta WHERE key = 'alluvium_bootstrap') AS bootstrap,
				(SELECT COUNT(*) FROM backfills WHERE did = ? AND collection IN (?, ?) AND completed = 1) AS done`
		)
		.bind(did, SITE, PAGE)
		.first<{ bootstrap: string | null; done: number }>();
	try {
		const state = JSON.parse(row?.bootstrap ?? 'null') as {
			phase?: string;
			collections?: string[];
		} | null;
		const loaded = state?.collections ?? [];
		if (state?.phase === 'complete' && loaded.includes(SITE) && loaded.includes(PAGE)) {
			bootstrapped.add(db);
			return true;
		}
	} catch {
		// Not an Alluvium generation.
	}
	return row?.done === 2;
}

/**
 * `page.atmo.site/self` and its pages from the index (`records_atmoSite`, `records_atmoPage`, D1 only).
 * Null when the index cannot answer for this DID; then the PDS is read instead (`siteRecord`):
 * - a query failed;
 * - the index was not loaded with `page.atmo.*` and Contrail's read-through of this DID (one
 *   `listRecords` per collection, 3 s, the first time a DID is asked for) did not complete, for
 *   example a DID it has never seen whose PDS was slow.
 *
 * A site saved on atmo.page is in the index at once: each `putRecord` of the save calls
 * `contrail.notify` (`repo.remote.ts`), which reads the record back and stores it. Edits made
 * elsewhere arrive with the next ingest (every 5 minutes).
 */
async function indexedSite(
	db: D1Database,
	did: Did
): Promise<{ site: Data | undefined; pages: Entry[] } | null> {
	const siteUri = `at://${did}/${SITE}/self`;
	try {
		await ensureInit(db);
		const read = async (name: 'atmoSite' | 'atmoPage', filters?: Record<string, string>) => {
			const out: Entry[] = [];
			let cursor: string | undefined;
			do {
				const page = await contrail.query(name, { did, filters, limit: 200, cursor }, db);
				for (const row of page.records) {
					if (row.record) {
						out.push({ uri: row.uri, cid: row.cid ?? undefined, value: JSON.parse(row.record) });
					}
				}
				cursor = page.cursor;
			} while (cursor && out.length < 1000);
			if (cursor) console.warn(`page.atmo index: ${did} ${name} cut off at ${out.length} records`);
			return out;
		};
		// Straight from D1 when the index holds this DID; otherwise through Contrail's read-through.
		const direct = await indexHolds(db, did);
		const [sites, pages] = direct
			? await Promise.all([read('atmoSite'), read('atmoPage', { site: siteUri })])
			: await Promise.all([
					indexed(db, did, 'atmoSite'),
					indexed(db, did, 'atmoPage', { site: siteUri })
				]);
		if (!sites || !pages) return null;
		if (!direct && !(await indexHolds(db, did))) return null;
		return { site: sites.find((entry) => entry.uri === siteUri)?.value, pages };
	} catch (cause) {
		console.error('page.atmo index read failed', cause);
		return null;
	}
}

/** `did`'s repository as `page-load` reads it: public reads from its PDS. */
function pdsRepo(did: Did, platform: App.Platform | undefined): SiteHost['repo'] {
	return {
		async getRecord(repo, collection, rkey) {
			// A repository without `site/self` is remembered for a few minutes
			// (`site-absence.server.ts`); a failed read is not.
			const site = collection === SITE && rkey === 'self';
			if (site && (await siteAbsent(platform, did))) return null;
			try {
				const record = await getRecord({ did: repo as Did, collection: collection as never, rkey });
				return record as RepoRecord;
			} catch (cause) {
				if (!notFound(cause)) throw cause;
				if (site) siteMissing(platform, did);
				return null;
			}
		},
		// Today's listing: a page the PDS refuses ends it (no error), as before.
		listRecords: async (repo, collection, opts) =>
			(await listRecords({
				did: repo as Did,
				collection: collection as `${string}.${string}.${string}`,
				limit: opts?.limit ?? 0
			})) as unknown as RepoRecord[]
	};
}

/** The index as `page-load` reads it: both `page.atmo` collections from one query, or nothing. */
function indexReader(db: D1Database): IndexReader {
	const sites = new Map<string, ReturnType<typeof indexedSite>>();
	const read = (did: string) => {
		if (!sites.has(did)) sites.set(did, indexedSite(db, did as Did));
		return sites.get(did)!;
	};
	return {
		async listRecords(did, collection) {
			const index = await read(did);
			if (!index) return { records: [], complete: false };
			const siteUri = `at://${did}/${SITE}/self`;
			const list: Entry[] =
				collection === SITE
					? index.site
						? [{ uri: siteUri, value: index.site }]
						: []
					: collection === PAGE
						? index.pages
						: [];
			return {
				records: list.map((entry) => ({
					uri: entry.uri,
					cid: entry.cid ?? '',
					value: entry.value
				})),
				complete: collection === SITE || collection === PAGE
			};
		}
	};
}

/** Blento as a `page-load` host: its PDS reads, its index, and legacy sites converted here. */
const siteHost = (did: Did, db: D1Database | undefined, platform?: App.Platform): SiteHost => ({
	repo: pdsRepo(did, platform),
	index: db ? indexReader(db) : undefined,
	legacy: true
});

export async function loadSite(
	did: Did,
	db: D1Database | undefined,
	path: string,
	platform: App.Platform | undefined,
	deps?: DepRecorder
): Promise<Loaded> {
	// The legacy records count only for a site they are converted from: a recorder of their own,
	// merged into `deps` when they are used.
	const legacyDeps = deps ? depRecorder() : undefined;
	const useLegacy = <T>(records: T) => {
		for (const entry of legacyDeps?.list() ?? []) deps?.add(entry.dep, entry.status);
		return records;
	};
	// With an index, the legacy read is cheap and runs alongside; without one, only if needed.
	const legacy = db ? legacyRecords(did, db, undefined, legacyDeps) : undefined;
	legacy?.catch(() => {});
	const loaded = await loadPageSite(siteHost(did, db, platform), { did, path, deps });
	if (loaded.kind === 'site') {
		return {
			site: loaded.site,
			pages: loaded.pages,
			migrated: true,
			todo: [],
			known: [],
			complete: loaded.complete
		};
	}
	return converted(did, useLegacy(await (legacy ?? legacyRecords(did, db, undefined, legacyDeps))));
}

/** A site without `page.atmo.site/self`: its legacy records through `migrate()`. */
function converted(did: Did, records: Awaited<ReturnType<typeof legacyRecords>>): Loaded {
	const known = [...records.pages, ...records.publications];
	const result = migrate(records);
	if (!result) {
		const home = `at://${did}/${PAGE}/empty`;
		return {
			site: { home },
			pages: [{ uri: home, value: { path: '/', sections: [] } }],
			migrated: false,
			todo: [],
			known
		};
	}
	return {
		site: result.site.value as unknown as Data,
		// Over the budget or depth limit, a converted page shows only its fallback too (§3.5).
		pages: result.pages.map((page) => ({
			uri: page.uri,
			value: checkedPage(page.value as unknown as Data)
		})),
		migrated: false,
		// `todo` names legacy pages; keep the tasks of every page, node ids are record keys.
		todo: result.todo,
		known
	};
}

/** `site.canonicalUrl` when it is an https URL (no trailing slash); anything else is ignored. */
function siteCanonicalUrl(site: Data): string | undefined {
	const value = str(site.canonicalUrl);
	if (!value) return undefined;
	try {
		const url = new URL(value);
		return url.protocol === 'https:' && !url.username && !url.password
			? url.href.replace(/\/$/, '')
			: undefined;
	} catch {
		return undefined;
	}
}

const PROFILE = 'app.bsky.actor.profile';
const PRONOUNS = 'app.nearhorizon.actor.pronouns';

export async function loadIdentity(did: Did, db: D1Database | undefined, deps?: DepRecorder) {
	// The handle in links and the PDS: the DID document.
	deps?.add(identityDep(did), 'ok');
	let profile: WebsiteData['profile'] | undefined;
	let pronounsRecord: PronounsRecord | undefined;
	const records: KnownRecord[] = [];
	if (db) {
		const profiles = await tryContrail('getProfile', async () => {
			const res = await getServerClient(db).get('app.blento.getProfile', {
				params: { actor: did }
			});
			return res.ok ? ((res.data.profiles ?? []) as ContrailProfile[]) : null;
		});
		if (profiles?.some((p) => p.did === did && p.collection === 'app.bsky.actor.profile')) {
			const extracted = extractProfileData(did, profiles);
			deps?.add(recordsDep(did, PROFILE, 'self'), 'ok');
			deps?.add(recordsDep(did, PRONOUNS, 'self'), 'ok');
			profile = extracted.profile;
			pronounsRecord = extracted.pronounsRecord;
			for (const entry of profiles) {
				if (entry.did === did && entry.collection && entry.rkey && entry.value) {
					records.push({
						uri: `at://${did}/${entry.collection}/${entry.rkey}`,
						value: entry.value
					});
				}
			}
		}
	}
	if (!profile) {
		try {
			[profile, pronounsRecord] = await Promise.all([
				getDetailedProfile({ did }) as Promise<WebsiteData['profile']>,
				deps
					? getRecord({ did, collection: PRONOUNS, rkey: 'self' }).then(
							(record) => {
								deps.add(recordsDep(did, PRONOUNS, 'self'), 'ok');
								return record as unknown as PronounsRecord;
							},
							(cause) => {
								deps.add(recordsDep(did, PRONOUNS, 'self'), notFound(cause) ? 'ok' : 'unavailable');
								return undefined;
							}
						)
					: getPronounsFromPDS(did)
			]);
			deps?.add(recordsDep(did, PROFILE, 'self'), 'ok');
		} catch (err) {
			deps?.add(recordsDep(did, PROFILE, 'self'), 'unavailable');
			// A DID that does not resolve to a repository is not a site; anything else is an error.
			if (!(await getPDS(did).catch(() => undefined))) error(404, 'Page not found');
			throw err;
		}
	}
	return { profile, pronounsRecord, records };
}

// ---------------------------------------------------------------------------------------------
// Data for lists and documents, through `@blento/sources`

interface DataContext {
	did: Did;
	base: string;
	sources: ResolveContext;
	pages: () => Promise<PageEntry[]>;
}

async function documentUrl(ctx: DataContext, value: Data): Promise<string | undefined> {
	const site = await publicationUrl(ctx.sources, str(value.site));
	return site ? site + (str(value.path) ?? '') : undefined;
}

export async function listEntries(
	node: AnyNode,
	ctx: DataContext,
	defer?: (events: FeedEvents) => void
): Promise<ListEntry[]> {
	const binding = obj(obj(node.generatedChildren).binding);
	const feed = configuredFeed(node as unknown as PageNode);
	if (feed) {
		const pages = binding.itemPage ? await ctx.pages() : [];
		return resolveFeed(
			feed,
			ctx.sources,
			str(binding.itemPage),
			(entry) => listEntry(entry, binding, ctx, pages),
			defer
		);
	}
	const { generated } = await resolveNode(node as never, ctx.sources);
	const out: ListEntry[] = [];
	if (!generated) return out;
	const pages = binding.itemPage ? await ctx.pages() : [];
	for (const entry of generated.items) {
		const row = await listEntry(entry, binding, ctx, pages);
		if (row) out.push(row);
	}
	return out;
}

async function listEntry(
	entry: BoundItem,
	binding: Data,
	ctx: DataContext,
	pages: PageEntry[]
): Promise<ListEntry | undefined> {
	return renderEntry(
		entry,
		binding.view === 'compact',
		(value) => documentUrl(ctx, value),
		(page, rkey) => itemHref(pages, ctx.base, page, rkey)
	);
}

/** A list's view hint, when it changes how its entries look. */
function listView(node: AnyNode): 'card' | 'compact' | undefined {
	const view = obj(obj(node.generatedChildren).binding).view;
	return view === 'card' || view === 'compact' ? view : undefined;
}

/**
 * A list's entries for the editor's preview: the list as the page would show it, read with the
 * owner's sources. Item pages are not resolved (the preview links nowhere).
 */
export async function previewList(
	did: Did,
	node: AnyNode,
	platform?: App.Platform
): Promise<{ entries: ListEntry[]; view?: 'card' | 'compact' }> {
	const sources = sourceContext({ did, platform });
	const entries = await listEntries(node, { did, base: '', sources, pages: async () => [] });
	return { entries, view: listView(node) };
}

const escape = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const renderer = new marked.Renderer();
renderer.link = ({ href, title, text }) =>
	`<a target="_blank" rel="noopener noreferrer" href="${href}" title="${title ?? ''}">${text}</a>`;

async function loadDocument(
	node: AnyNode,
	ctx: DataContext,
	sitePublication: string | undefined
): Promise<{
	document: DocumentData;
	canonical?: string;
	share: NonNullable<ShareSource['document']>;
} | null> {
	const content = obj(node.content);
	// The item page's record (`#routeRecord`, filter included) or a stored URI.
	const result = await resolveSource(content, ctx.sources);
	if (result.status === 'unavailable') return null;
	const record = result.data as RecordEntry;
	if (record.collection !== DOCUMENT) return null;
	const value = obj(record.value);
	const repo = record.repo;
	const body = obj(value.content);
	const markdown =
		typeOf(body) === 'at.markpub.markdown'
			? str(obj(body.text).markdown)
			: typeOf(body) === 'app.blento.markdown'
				? str(body.value)
				: undefined;
	const text = str(value.textContent);
	const html = markdown
		? sanitize(marked.parse(markdown, { renderer }) as string)
		: text
			? text
					.split(/\n+/)
					.map((paragraph) => `<p>${escape(paragraph)}</p>`)
					.join('')
			: undefined;
	const own = await documentUrl(ctx, value);
	const cover = obj(value.coverImage);
	return {
		document: {
			title: str(value.title) ?? 'Untitled',
			description: str(value.description),
			publishedAt: str(value.publishedAt),
			html,
			sourceUrl: html ? undefined : own,
			coverImage: obj(cover.ref).$link
				? getCDNImageBlobUrl({ did: repo, blob: cover as never, type: 'jpeg' })
				: undefined
		},
		// The document's own address, unless this site is its publication.
		canonical: value.site !== sitePublication ? own : undefined,
		// Its cover only when it is the owner's own blob: the card reads nothing of anyone else's.
		share: {
			title: str(value.title) ?? 'Untitled',
			description: str(value.description),
			publishedAt: str(value.publishedAt),
			...(repo === ctx.did && blobRef(cover) && { cover: blobRef(cover) })
		}
	};
}

/** A link card to a Bluesky feed: its name, description and avatar from the feed's record. */
const feedUri = (node: AnyNode) =>
	typeOf(node.content) === 'page.atmo.content#recordRef' ? str(obj(node.content).uri) : undefined;

async function feedGenerator(leaf: Leaf, uri: string, sources: ResolveContext): Promise<void> {
	const data = leaf.item.cardData;
	const result = await resolveSource({ $type: 'page.atmo.content#recordRef', uri }, sources).catch(
		() => undefined
	);
	if (!result || result.status === 'unavailable') return;
	const record = result.data as RecordEntry;
	const value = obj(record.value);
	data.title = str(value.displayName)?.slice(0, 300) ?? data.title;
	data.description = str(value.description)?.slice(0, 3000);
	const avatar = obj(value.avatar);
	if (avatar.$type === 'blob' && str(obj(avatar.ref).$link)) {
		data.favicon = getCDNImageBlobUrl({ did: record.repo, blob: avatar as never, type: 'jpeg' });
	}
}

const sortKeys = (data: Record<string, unknown>) =>
	Object.fromEntries(
		Object.keys(data)
			.sort()
			.map((key) => [key, data[key]])
	);

function memo<T>(load: () => Promise<T>): () => Promise<T> {
	let value: Promise<T> | undefined;
	return () => (value ??= load());
}

// ---------------------------------------------------------------------------------------------

export interface ViewOptions {
	did: Did;
	/** Site path, for example `/` or `/blog/3k…`. */
	path: string;
	/** `/p/<handle>`, or empty where the site is served at the root. */
	base: string;
	cache?: CacheService;
	platform?: App.Platform;
	/** Records the caller already has (the editor): nothing is read for the site itself. */
	loaded?: Loaded;
	/** A preset id to preview in place of the stored look (local development only). */
	preset?: string | null;
	/** Also return `routes` (a store render of the home page). */
	routes?: boolean;
}

/** `data`: identity and card data in the shape the existing profile and card components expect. */
export interface LoadedView {
	view: AtmoView;
	data: WebsiteData;
}

/** A render's result, with what it depends on (absent for the editor, which passes `loaded`). */
export type RenderedView = LoadedView & {
	render?: RenderDeps;
	/** Every path of the site (`sitePaths`), for the page store. Only with `routes: true`. */
	routes?: string[];
};

export async function loadView(options: ViewOptions): Promise<RenderedView> {
	const { did, base, cache, platform } = options;
	const path = normalizePath(options.path);
	const db = platform?.env?.DB;
	// Every read of this render, for the page store (planning/page-cache.md §2). The editor hands
	// in its records (`loaded`) and is never stored: nothing is recorded.
	const recorder = options.loaded ? undefined : depRecorder();

	const [loaded, identity] = await Promise.all([
		options.loaded ?? span('site', () => loadSite(did, db, path, platform, recorder)),
		span('identity', () => loadIdentity(did, db, recorder))
	]);
	const { site, migrated, todo } = loaded;
	const home = String(site.home);
	const match = route(loaded.pages, home, path);
	if (!match) error(404, 'Page not found');
	const page = match.page.value;

	// Everything of the site's pages: already there, or one listing when a link needs it.
	const direct = migrated && !loaded.complete && loaded.pages.length === 1 && path === '/';
	const pages = memo(async () =>
		direct ? await listPages(siteHost(did, db, platform), did, recorder) : loaded.pages
	);

	// Every card type through the legacy `Item` bridge (step 4a); the registry picks the type.
	const bridge = bridgeCards({
		lookThemes: { page: page.theme, site: site.theme },
		did,
		todo,
		platformHex: (platform) => platformsData[platform]?.hex,
		detectPlatform,
		view: () => import('./view/Bridged.svelte')
	});
	const stored = (Array.isArray(page.sections) ? page.sections : []) as AnyNode[];
	const nodes = structuredClone(stored);
	const sections = pageSections(nodes, {
		cards: createCardRegistry(bridge.types),
		leaf: bridge.leaf,
		fallback: bridge.leaf,
		repair: migrated ? undefined : repairGrid
	});
	const stickers = stickerViews(nodes as PageNode[], (node) => bridge.leaf(node));
	const photos = photoViews(nodes as PageNode[], (node) => bridge.leaf(node));
	const sectionPhotos = sections.flatMap((section) =>
		section.type === 'profile' ? [] : (photos.get(section.id) ?? [])
	);
	// Uploaded artwork needs ordinary blob resolution (including SVG). An original-artwork
	// link is verified by the viewer, never by a link preview or other card source.
	const all = [
		...leaves(sections),
		...sectionPhotos.filter((p) => p.leaf.body.kind === 'image').map((p) => p.leaf),
		...stickers.filter((s) => !s.ref && s.leaf.body.kind === 'image').map((s) => s.leaf)
	];
	const byId = new Map<string, AnyNode>();
	const index = (list: AnyNode[]) => {
		for (const node of list) {
			byId.set(node.id, node);
			if (Array.isArray(node.children)) index(node.children);
		}
	};
	index(nodes);

	// One context per render: requests are shared and counted against one budget.
	const sources = sourceContext({
		did,
		platform,
		routeParams: match.params,
		known: { records: [...identity.records, ...loaded.known] },
		deps: recorder
	});
	const dataContext: DataContext = { did, base, sources, pages };

	const profile = identity.profile;
	const handle =
		profile.handle && profile.handle !== 'handle.invalid' ? (profile.handle as string) : did;
	const cards = all.filter((leaf) => leaf.body.kind === 'card').map((leaf) => leaf.item);
	let canonical: string | undefined;
	let documentTitle: string | undefined;
	let shareDocument: ShareSource['document'];
	let pds: Promise<string | undefined> | undefined;

	const sourced = all.filter((leaf) => leaf.body.kind === 'card' && hasAdapter(leaf.item.cardType));
	const oldCards = cards.filter((card) => !hasAdapter(card.cardType));
	const [oldData, cardData] = await Promise.all([
		span('old', () => loadAdditionalData(oldCards, { did, handle, cache, platform })),
		span('sources', () =>
			loadCardData(
				sourced.flatMap((leaf) => {
					const node = byId.get(leaf.id);
					return node ? [{ item: leaf.item, node }] : [];
				}),
				{ ctx: sources, did, platform }
			)
		),
		...all.map(async (leaf) => {
			const node = byId.get(leaf.id);
			if (!node) return;
			if (leaf.body.kind === 'list' && node.generatedChildren) {
				const body = leaf.body;
				body.entries = await listEntries(node, dataContext, (events) => {
					body.events = events;
				}).catch(() => []);
				const feed = configuredFeed(node as unknown as PageNode);
				const view = feedView(feed?.presentation, listView(node));
				const limit = photoLimit(feed);
				if (limit) body.photoLimit = limit;
				if (feed && gallerySources(feed.sources)) body.galleryPhotos = true;
				const carousel = postCarousel(feed, did);
				if (carousel) body.postCarousel = carousel;
				if (writingLayout(feed)) body.writing = true;
				if (view) leaf.body.view = view;
			} else if (leaf.body.kind === 'document') {
				const result = await loadDocument(node, dataContext, str(site.publication));
				// An item page without its record is not a page.
				if (!result && typeOf(obj(obj(node.content).context)) === 'page.atmo.source#routeRecord') {
					error(404, 'Not found');
				}
				leaf.body.document = result?.document ?? null;
				if (result && Object.keys(match.params).length) {
					result.document.back = listOf(await pages(), home, base, match.page.uri);
				}
				canonical ??= result?.canonical;
				documentTitle ??= result?.document.title;
				if (result && Object.keys(match.params).length) shareDocument ??= result.share;
			} else if (/^at:\/\/[^/]+\/app\.bsky\.feed\.generator\//.test(feedUri(node) ?? '')) {
				await feedGenerator(leaf, feedUri(node)!, sources);
			} else if (leaf.body.kind === 'image' && !leaf.body.src.includes(':')) {
				// A blob the image CDN does not serve (SVG): straight from the PDS.
				const host = await (pds ??= getPDS(did).catch(() => {
					recorder?.add(identityDep(did), 'unavailable');
					return undefined;
				}));
				leaf.body.src = host
					? `${host.replace(/\/$/, '')}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(leaf.body.src)}`
					: '';
			}
		})
	]);

	// In a fixed order (not the order the loads finished in), so the same data renders the same.
	const additionalData = sortKeys({ ...oldData, ...cardData });
	if (recorder) {
		const loaders = oldCards.filter((card) => {
			const definition = CardDefinitionsByType[card.cardType];
			return !!(definition?.loadData || definition?.loadDataServer);
		});
		oldLoaderDeps(loaders, oldData, { did, now: Date.now() }, recorder);
	}

	// Links to a page of this site: the page's address here.
	const local = all.filter((leaf) =>
		String(leaf.item.cardData.href).startsWith(`at://${did}/${PAGE}/`)
	);
	if (local.length) {
		const list = await pages();
		for (const leaf of local) {
			leaf.item.cardData.href = pageHref(list, home, base, leaf.item.cardData.href) ?? '';
			leaf.item.cardData.domain = undefined;
		}
	}

	// Navigation: page records become paths of this site, everything else is an external link.
	const navigation: NavItem[] = [];
	const items = Array.isArray(site.navigation) ? (site.navigation as Data[]) : [];
	if (items.length) {
		const list = await pages();
		const here = sitePath(base, path);
		for (const item of items) {
			const uri = str(item.uri);
			const label = str(item.label);
			if (!uri || !label) continue;
			const internal = uri.startsWith('at://') ? pageHref(list, home, base, uri) : undefined;
			if (!internal && !/^https?:\/\//.test(uri)) continue;
			navigation.push({
				label,
				href: internal ?? uri,
				external: !internal,
				current:
					internal === here ||
					(!!internal && internal !== (base || '/') && here.startsWith(`${internal}/`))
			});
		}
	}

	// Split covers point to page records, not menu positions or editable paths.
	const covers: NonNullable<AtmoView['covers']> = Object.create(null);
	for (const section of sections) {
		if (section.type !== 'flow' || section.sectionKind !== 'split') continue;
		const uri = str(section.options?.projectPage);
		if (!uri?.startsWith(`at://${did}/${PAGE}/`)) continue;
		const list = await pages();
		const href = pageHref(list, home, base, uri);
		if (!href) continue;
		const target = list.find((entry) => entry.uri === uri)?.value;
		if (!target) continue;
		const title =
			str(items.find((item) => item.uri === uri)?.label) ||
			str(target.title)?.trim() ||
			(uri === home ? 'Home' : (str(target.path) ?? 'Page'));
		for (const child of section.children)
			if (child.type === 'leaf' && !child.splitSide && photoLeaf(child))
				covers[child.id] = { href, title };
	}

	const position = sections.find((node) => node.type === 'profile')?.position;
	// An icon the write step still has to upload again under an image type: shown by its CID.
	const pendingIcon = todo.find((task) => task.kind === 'reuploadIcon');
	const icon = pendingIcon
		? { $type: 'blob', ref: { $link: pendingIcon.cid }, mimeType: pendingIcon.mimeType, size: 0 }
		: obj(obj(site.icon).image);
	// Editor views supply the draft candidate to the editor. Public pages must check the
	// binding, even between publishing a replacement and connecting it.
	const candidate = siteCanonicalUrl(site);
	const address = options.loaded
		? undefined
		: await publishedAddress({ platform, did, handle, publicationUrl: candidate }, path);
	const siteCanonical = address ? (address.domain ? address.home : undefined) : candidate;
	const legacy: WebsiteData = {
		page: 'blento.self',
		did,
		handle,
		publication: {
			name: str(site.name),
			description: typeof site.description === 'string' ? site.description : undefined,
			icon: icon.$type === 'blob' ? (icon as never) : undefined,
			url: siteCanonical,
			preferences: { profilePosition: position ?? 'side', hideProfileSection: !position }
		},
		profile,
		additionalData,
		pronouns: formatPronouns(identity.pronounsRecord, profile),
		pronounsRecord: identity.pronounsRecord,
		// 0 (none), not the time of the render: the same records render the same.
		updatedAt: Date.parse(str(page.updatedAt) ?? '') || 0,
		version: 1
	};

	const name = legacy.publication.name || profile.displayName || handle;
	const title = documentTitle ?? str(page.title);
	const header = readHeader(page.theme);
	const favicon = siteImage(site, 'favicon');
	// A page's own image wins over the site's.
	const share = siteImage(page, 'openGraphImage') ?? siteImage(site, 'openGraphImage');
	// Without an uploaded image: the generated card, linked by its version. An item page whose
	// document did not load keeps the site's card rather than inventing one.
	const shareImage = share
		? undefined
		: await shareImageUrl(
				shareCard({
					site,
					// Use the repaired placements and omit the same legacy section labels
					// as pageSections and the image route. A card's own label stays visible.
					page: migrated
						? page
						: {
								...page,
								sections: nodes.map((node) =>
									node.kind === 'container' && node.label ? { ...node, label: undefined } : node
								)
							},
					profile: shareProfile(identity.records, did, profile),
					handle: handle === did ? undefined : handle,
					domain: siteCanonical ? new URL(siteCanonical).host : undefined,
					document: shareDocument
				}),
				did,
				path
			);
	const view = {
		did,
		handle,
		migrated,
		base,
		title: title ? `${title} · ${name}` : name,
		description:
			str(page.description) ?? legacy.publication.description ?? profile.description ?? '',
		...(share && {
			openGraphImage: `${CDN_URL}/img/feed_fullsize/plain/${did}/${share.ref.$link}@jpeg`
		}),
		...(shareImage && { shareImage }),
		icon:
			(favicon ? getCDNImageBlobUrl({ did, blob: favicon }) : undefined) ??
			(legacy.publication.icon
				? getCDNImageBlobUrl({ did, blob: legacy.publication.icon as never })
				: undefined) ??
			profile.avatar,
		canonical:
			canonical ??
			address?.page ??
			(siteCanonical ? siteCanonical + (path === '/' ? '' : path) : undefined),
		theme: siteTheme(site.theme, page.theme, options.preset),
		...(Object.keys(covers).length && { covers }),
		...(obj(page.theme).shareLayout === true && {
			layoutCode: layoutCode(stored as PageNode[], { ...obj(site.theme), ...obj(page.theme) })
		}),
		navigation,
		...(header && { header }),
		sections,
		...(stickers.length && { stickers }),
		...(sectionPhotos.length && { sectionPhotos }),
		empty: all.length === 0 && !stickers.length && path === '/' && !migrated
	};
	const routes = options.routes ? sitePaths(await pages(), home) : undefined;
	return {
		view,
		data: legacy,
		...(recorder ? { render: finish(recorder) } : {}),
		...(routes ? { routes } : {})
	};
}

// ---------------------------------------------------------------------------------------------
// Share cards (`lib/og`)

/**
 * What a page's share card is drawn from, read the way `loadView` reads it but nothing else: the
 * site, the page at `path`, the owner's identity and, on an item page, its document. No card
 * data, no lists, no third-party sources. Undefined for a path the site does not have.
 */
export async function loadShareSource(options: {
	did: Did;
	path: string;
	platform?: App.Platform;
}): Promise<ShareSource | undefined> {
	const { did, platform } = options;
	const path = normalizePath(options.path);
	const db = platform?.env?.DB;
	const [loaded, identity] = await Promise.all([
		loadSite(did, db, path, platform),
		loadIdentity(did, db)
	]);
	const { site } = loaded;
	const match = route(loaded.pages, String(site.home), path);
	if (!match) return;
	const page = match.page.value;
	const profile = identity.profile;
	const handle =
		profile.handle && profile.handle !== 'handle.invalid' ? (profile.handle as string) : did;
	let document: ShareSource['document'];
	if (Object.keys(match.params).length) {
		const node = ((Array.isArray(page.sections) ? page.sections : []) as AnyNode[]).find(
			(n) => typeOf(obj(obj(n.content).context)) === 'page.atmo.source#routeRecord'
		);
		if (node) {
			const sources = sourceContext({
				did,
				platform,
				routeParams: match.params,
				known: { records: [...identity.records, ...loaded.known] }
			});
			const ctx: DataContext = { did, base: '', sources, pages: async () => loaded.pages };
			const result = await loadDocument(node, ctx, str(site.publication)).catch(() => null);
			if (!result) return;
			document = result.share;
		}
	}
	const { domain } = await publishedAddress(
		{ platform, did, handle, publicationUrl: siteCanonicalUrl(site) },
		path
	);
	return {
		site,
		page,
		repair: loaded.migrated ? undefined : repairGrid,
		profile: shareProfile(identity.records, did, profile),
		handle: handle === did ? undefined : handle,
		domain,
		document
	};
}
