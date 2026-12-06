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
import type { PostView } from '@atcute/bluesky/types/app/feed/defs';
import { migrate, type LegacyRecord, type Todo } from '@blento/atmo-page';
import {
	getDetailedProfile,
	getPDS,
	getRecord,
	listRecords,
	getCDNImageBlobUrl
} from '#lib/atproto/methods.ts';
import { getServerClient } from '#lib/contrail/index.ts';
import type { CacheService } from '#lib/helpers/cache.ts';
import { sanitize } from '#lib/helpers/sanitize.ts';
import { compactItems, fixAllCollisions } from '#lib/layout/index.ts';
import type { Item, PronounsRecord, WebsiteData } from '#lib/types.ts';
import {
	extractProfileData,
	formatPronouns,
	getPronounsFromPDS,
	loadAdditionalData,
	tryContrail,
	type ContrailProfile
} from '#lib/website/data/load.ts';
// After the card registry (through load.ts): the registry has import cycles that need it first.
import { detectPlatform, platformsData } from '#lib/cards/social/BigSocialCard/index.ts';
import { isPlaced, toLeaf, type AnyNode, type ItemContext } from './item.ts';
import { itemHref, normalizePath, pageHref, route, sitePath, type PageEntry } from './route.ts';
import { runQuery } from './sources.ts';
import { resolveTheme } from './theme.ts';
import type { DocumentData, Leaf, ListEntry, LoadedView, NavItem, ViewNode } from './types.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value !== '' ? value : undefined;
const typeOf = (value: unknown) => str(obj(value).$type);

const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';
const DOCUMENT = 'site.standard.document';

interface Loaded {
	site: Data;
	pages: PageEntry[];
	migrated: boolean;
	todo: Todo[];
}

// ---------------------------------------------------------------------------------------------
// Records

type Entry = { uri: string; cid?: string; value: Data };

/** Every record of one legacy collection, from the index. */
async function indexed(db: D1Database, actor: Did, name: string): Promise<Entry[] | null> {
	return tryContrail(`${name}.listRecords`, async () => {
		const client = getServerClient(db);
		const out: Entry[] = [];
		let cursor: string | undefined;
		do {
			const res = await (client as any).get(`app.blento.${name}.listRecords`, {
				params: { actor, limit: 200, cursor }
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

const fromPds = (did: Did, collection: `${string}.${string}.${string}`) =>
	listRecords({ did, collection, limit: 0 })
		.then((records) => records as unknown as Entry[])
		.catch(() => [] as Entry[]);

/** The legacy records of a repository: from the index when there is one, else from the PDS. */
async function legacyRecords(did: Did, db: D1Database | undefined) {
	const names = ['card', 'section', 'node', 'page'] as const;
	const lists = db ? await Promise.all(names.map((name) => indexed(db, did, name))) : null;
	const [cards, sections, nodes, pages] =
		lists && lists[0]
			? lists.map((list) => list ?? [])
			: await Promise.all(names.map((name) => fromPds(did, `app.blento.${name}`)));
	// Older sites keep their settings in the publication record.
	const publications = pages.some((record) => record.uri.endsWith('/blento.self'))
		? []
		: await getRecord({ did, collection: 'site.standard.publication', rkey: 'blento.self' })
				.then((record) => [record as Entry])
				.catch(() => [] as Entry[]);
	return { did, cards, sections, nodes, pages, publications } satisfies {
		did: string;
		[key: string]: LegacyRecord[] | string;
	};
}

const stored = (did: Did, rkey: string, collection: typeof SITE | typeof PAGE) =>
	getRecord({ did, collection, rkey })
		.then((record) => record.value as Data)
		.catch(() => undefined);

async function loadSite(did: Did, db: D1Database | undefined, path: string): Promise<Loaded> {
	// With an index, the legacy read is cheap and runs alongside; without one, only if needed.
	const legacy = db ? legacyRecords(did, db) : undefined;
	legacy?.catch(() => {});
	const site = await stored(did, 'self', SITE);
	if (site && str(site.home)) {
		const siteUri = `at://${did}/${SITE}/self`;
		const home = String(site.home);
		// One page is read directly; navigation or a path needs the listing.
		const direct = path === '/' && !(Array.isArray(site.navigation) && site.navigation.length);
		const homeKey = home.slice(home.lastIndexOf('/') + 1);
		const pages: PageEntry[] = direct
			? [{ uri: home, value: (await stored(did, homeKey, PAGE)) ?? {} }]
			: (await fromPds(did, PAGE)).filter((entry) => entry.value.site === siteUri);
		return { site, pages, migrated: true, todo: [] };
	}
	const result = migrate(await (legacy ?? legacyRecords(did, db)));
	if (!result) {
		const home = `at://${did}/${PAGE}/empty`;
		return {
			site: { home },
			pages: [{ uri: home, value: { path: '/', sections: [] } }],
			migrated: false,
			todo: []
		};
	}
	return {
		site: result.site.value as unknown as Data,
		pages: result.pages.map((page) => ({ uri: page.uri, value: page.value as unknown as Data })),
		migrated: false,
		// `todo` names legacy pages; keep the tasks of every page, node ids are record keys.
		todo: result.todo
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

async function loadIdentity(did: Did, db: D1Database | undefined) {
	let profile: WebsiteData['profile'] | undefined;
	let pronounsRecord: PronounsRecord | undefined;
	if (db) {
		const profiles = await tryContrail('getProfile', async () => {
			const res = await getServerClient(db).get('app.blento.getProfile', {
				params: { actor: did }
			});
			return res.ok ? ((res.data.profiles ?? []) as ContrailProfile[]) : null;
		});
		if (profiles?.some((p) => p.did === did && p.collection === 'app.bsky.actor.profile')) {
			const extracted = extractProfileData(did, profiles);
			profile = extracted.profile;
			pronounsRecord = extracted.pronounsRecord;
		}
	}
	if (!profile) {
		try {
			[profile, pronounsRecord] = await Promise.all([
				getDetailedProfile({ did }) as Promise<WebsiteData['profile']>,
				getPronounsFromPDS(did)
			]);
		} catch (err) {
			// A DID that does not resolve to a repository is not a site; anything else is an error.
			if (!(await getPDS(did).catch(() => undefined))) error(404, 'Page not found');
			throw err;
		}
	}
	return { profile, pronounsRecord };
}

// ---------------------------------------------------------------------------------------------
// Layout

/** The legacy renderer repairs overlaps on every read; a converted page gets the same repair. */
function repairGrid(children: AnyNode[]): void {
	const items = children.map((child) => {
		const placement = obj(child.placement);
		const wide = obj(placement.wide);
		const narrow = obj(placement.default);
		return {
			id: child.id,
			x: wide.x,
			y: wide.y,
			w: wide.width,
			h: wide.height,
			mobileX: narrow.x,
			mobileY: narrow.y,
			mobileW: narrow.width,
			mobileH: narrow.height
		} as Item;
	});
	for (const mobile of [false, true]) {
		fixAllCollisions(items, mobile);
		compactItems(items, mobile);
	}
	children.forEach((child, index) => {
		const placement = obj(child.placement);
		const item = items[index];
		Object.assign(obj(placement.wide), { x: item.x, y: item.y });
		Object.assign(obj(placement.default), { x: item.mobileX, y: item.mobileY });
	});
}

const widthOf = (node: AnyNode) => {
	const width = obj(node.style).width;
	return width === 'narrow' || width === 'full' ? width : undefined;
};

/**
 * `repair`: the page was converted from legacy records. Its grids get the legacy renderer's
 * overlap repair, and its section labels stay hidden (a legacy section's name was never shown).
 */
function toView(node: AnyNode, ctx: ItemContext, repair: boolean, top: boolean): ViewNode | null {
	if (typeOf(node.content) === 'page.atmo.content#profile') {
		return {
			type: 'profile',
			id: node.id,
			position: obj(node.presentation).position === 'side' ? 'side' : 'top'
		};
	}
	const children = Array.isArray(node.children) ? node.children : undefined;
	const container = node.kind === 'container' || (node.kind !== 'leaf' && !!children);
	// A list, or a container inside a grid cell, is drawn as one unit.
	if (!container || node.generatedChildren || !top) return toLeaf(node, ctx);

	const layout = obj(node.layout);
	if (typeOf(layout) === 'page.atmo.layout#grid') {
		const placed = (children ?? []).every(isPlaced);
		if (placed && repair && children) repairGrid(children);
		const narrow = Number(obj(layout.default).columns) || 4;
		return {
			type: 'grid',
			id: node.id,
			label: repair ? undefined : str(node.label),
			rows: layout.rows === 'square' ? 'square' : 'auto',
			columns: { narrow, wide: Number(obj(layout.wide).columns) || narrow },
			placed,
			children: (children ?? [])
				.map((child) => toLeaf(child, ctx))
				.filter((leaf): leaf is Leaf => leaf !== null),
			width: widthOf(node)
		};
	}
	// `#flow`, and the fallback for a layout this renderer does not know.
	const flow = typeOf(layout) === 'page.atmo.layout#flow' ? layout : {};
	const align = flow.align;
	return {
		type: 'flow',
		id: node.id,
		label: repair ? undefined : str(node.label),
		horizontal: flow.direction === 'horizontal',
		wrap: flow.wrap === true,
		align: align === 'start' || align === 'center' || align === 'end' ? align : undefined,
		children: (children ?? [])
			.map((child) =>
				Array.isArray(child.children) && !child.generatedChildren
					? toView(child, ctx, repair, true)
					: toLeaf(child, ctx)
			)
			.filter((child): child is ViewNode => child !== null),
		width: widthOf(node)
	};
}

function leaves(nodes: ViewNode[], out: Leaf[] = []): Leaf[] {
	for (const node of nodes) {
		if (node.type === 'leaf') out.push(node);
		else if (node.type !== 'profile') leaves(node.children, out);
	}
	return out;
}

// ---------------------------------------------------------------------------------------------
// Data for lists and documents (thin; `@blento/sources` replaces this)

interface DataContext {
	did: Did;
	base: string;
	pages: () => Promise<PageEntry[]>;
	documents: () => Promise<Entry[]>;
	publicationUrl: (uri: string) => Promise<string | undefined>;
}

async function documentUrl(ctx: DataContext, value: Data): Promise<string | undefined> {
	const site = str(value.site);
	if (!site) return undefined;
	const path = str(value.path) ?? '';
	if (/^https?:/.test(site)) return site.replace(/\/$/, '') + path;
	const url = await ctx.publicationUrl(site);
	return url ? url.replace(/\/$/, '') + path : undefined;
}

async function listEntries(node: AnyNode, ctx: DataContext): Promise<ListEntry[]> {
	const generated = obj(node.generatedChildren);
	const binding = obj(generated.binding);
	const inputs = Array.isArray(node.inputs) ? (node.inputs as Data[]) : [];
	const source = obj(inputs.find((input) => input.name === generated.input)?.source);
	const max = Number(generated.maxItems ?? source.limit ?? 50);
	const out: ListEntry[] = [];

	if (typeOf(binding) === 'page.atmo.binding#items') {
		const result = await runQuery(source, ctx.did);
		const list = String(binding.path ?? '')
			.split('.')
			.reduce<unknown>((value, key) => (value == null ? undefined : obj(value)[key]), result);
		for (const raw of Array.isArray(list) ? list : []) {
			if (out.length >= max) break;
			const item = obj(raw);
			const post = obj(item.post).uri ? obj(item.post) : item;
			if (str(post.uri)?.includes('/app.bsky.feed.post/') && post.record && post.author) {
				out.push({ kind: 'post', post: post as unknown as PostView });
				continue;
			}
			const href = str(item.url) ?? str(item.link) ?? str(item.html_url);
			const title = str(item.title) ?? str(item.name) ?? str(item.login);
			if (href && title && /^https?:\/\//.test(href)) {
				out.push({
					kind: 'link',
					href,
					title,
					description: binding.view === 'compact' ? undefined : str(item.summary),
					date: str(item.publishedAt) ?? str(item.date)
				});
			}
		}
		return out;
	}

	if (typeOf(source) !== 'page.atmo.source#repoRecords') return out;
	if (source.collection !== DOCUMENT || (source.repo && source.repo !== ctx.did)) return out;
	const publication = str(binding.publication);
	const documents = (await ctx.documents())
		.filter((record) => !publication || record.value.site === publication)
		.sort((a, b) => String(b.value.publishedAt).localeCompare(String(a.value.publishedAt)));
	const pages = binding.itemPage ? await ctx.pages() : [];
	for (const record of documents.slice(0, max)) {
		const rkey = record.uri.slice(record.uri.lastIndexOf('/') + 1);
		const internal = itemHref(pages, ctx.base, binding.itemPage, rkey);
		const href = internal ?? (await documentUrl(ctx, record.value));
		if (!href) continue;
		out.push({
			kind: 'link',
			href,
			internal: !!internal,
			title: str(record.value.title) ?? 'Untitled',
			description: str(record.value.description),
			date: str(record.value.publishedAt)
		});
	}
	return out;
}

const escape = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const renderer = new marked.Renderer();
renderer.link = ({ href, title, text }) =>
	`<a target="_blank" rel="noopener noreferrer" href="${href}" title="${title ?? ''}">${text}</a>`;

async function loadDocument(
	node: AnyNode,
	ctx: DataContext,
	params: Record<string, string>,
	sitePublication: string | undefined
): Promise<{ document: DocumentData; canonical?: string } | null> {
	const content = obj(node.content);
	const context = obj(content.context);
	let repo = ctx.did as string;
	let rkey: string | undefined;
	if (typeOf(context) === 'page.atmo.source#routeRecord') {
		rkey = params[str(context.param) ?? 'rkey'];
		repo = str(context.repo) ?? repo;
	} else {
		const match = /^at:\/\/(did:[^/]+)\/[^/]+\/([^/]+)$/.exec(str(content.uri) ?? '');
		if (match) [, repo, rkey] = match;
	}
	if (!rkey || !/^[A-Za-z0-9._:~-]{1,512}$/.test(rkey)) return null;
	const value = await getRecord({ did: repo as Did, collection: DOCUMENT, rkey })
		.then((record) => record.value as Data)
		.catch(() => undefined);
	if (!value) return null;
	const filter = obj(context.filter);
	if (typeOf(filter) === 'page.atmo.source#documentFilter' && value.site !== filter.publication) {
		return null;
	}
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
		canonical: value.site !== sitePublication ? own : undefined
	};
}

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
}

export async function loadView(options: ViewOptions): Promise<LoadedView> {
	const { did, base, cache, platform } = options;
	const path = normalizePath(options.path);
	const db = platform?.env?.DB;

	const [loaded, identity] = await Promise.all([loadSite(did, db, path), loadIdentity(did, db)]);
	const { site, migrated, todo } = loaded;
	const home = String(site.home);
	const match = route(loaded.pages, home, path);
	if (!match) error(404, 'Page not found');
	const page = match.page.value;
	const siteUri = `at://${did}/${SITE}/self`;

	// Everything of the site's pages: already there, or one listing when a link needs it.
	const direct = migrated && loaded.pages.length === 1 && path === '/';
	const pages = memo(async () =>
		direct
			? (await fromPds(did, PAGE)).filter((entry) => entry.value.site === siteUri)
			: loaded.pages
	);

	const itemContext: ItemContext = {
		did,
		todo,
		platformHex: (platform) => platformsData[platform]?.hex,
		detectPlatform
	};
	const stored = (Array.isArray(page.sections) ? page.sections : []) as AnyNode[];
	const nodes = structuredClone(stored);
	const sections = nodes
		.map((node) => toView(node, itemContext, !migrated, true))
		.filter((node): node is ViewNode => node !== null);
	const all = leaves(sections);
	const byId = new Map<string, AnyNode>();
	const index = (list: AnyNode[]) => {
		for (const node of list) {
			byId.set(node.id, node);
			if (Array.isArray(node.children)) index(node.children);
		}
	};
	index(nodes);

	const dataContext: DataContext = {
		did,
		base,
		pages,
		documents: memo(() => fromPds(did, DOCUMENT)),
		publicationUrl: (() => {
			const seen = new Map<string, Promise<string | undefined>>();
			return (uri: string) => {
				const parts = /^at:\/\/(did:[^/]+)\/([^/]+)\/([^/]+)$/.exec(uri);
				if (!parts) return Promise.resolve(undefined);
				if (!seen.has(uri)) {
					seen.set(
						uri,
						getRecord({ did: parts[1] as Did, collection: parts[2] as never, rkey: parts[3] })
							.then((record) => str(record.value?.url))
							.catch(() => undefined)
					);
				}
				return seen.get(uri)!;
			};
		})()
	};

	const profile = identity.profile;
	const handle =
		profile.handle && profile.handle !== 'handle.invalid' ? (profile.handle as string) : did;
	const cards = all.filter((leaf) => leaf.body.kind === 'card').map((leaf) => leaf.item);
	let canonical: string | undefined;
	let documentTitle: string | undefined;
	let pds: Promise<string | undefined> | undefined;

	const [additionalData] = await Promise.all([
		loadAdditionalData(cards, { did, handle, cache, platform }),
		...all.map(async (leaf) => {
			const node = byId.get(leaf.id);
			if (!node) return;
			if (leaf.body.kind === 'list' && node.generatedChildren) {
				leaf.body.entries = await listEntries(node, dataContext).catch(() => []);
			} else if (leaf.body.kind === 'document') {
				const result = await loadDocument(node, dataContext, match.params, str(site.publication));
				// An item page without its record is not a page.
				if (!result && typeOf(obj(obj(node.content).context)) === 'page.atmo.source#routeRecord') {
					error(404, 'Not found');
				}
				leaf.body.document = result?.document ?? null;
				canonical ??= result?.canonical;
				documentTitle ??= result?.document.title;
			} else if (leaf.body.kind === 'image' && !leaf.body.src.includes(':')) {
				// A blob the image CDN does not serve (SVG): straight from the PDS.
				const host = await (pds ??= getPDS(did).catch(() => undefined));
				leaf.body.src = host
					? `${host.replace(/\/$/, '')}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(leaf.body.src)}`
					: '';
			}
		})
	]);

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

	const position = sections.find((node) => node.type === 'profile')?.position;
	const icon = obj(obj(site.icon).image);
	const legacy: WebsiteData = {
		page: 'blento.self',
		did,
		handle,
		cards,
		sections: [],
		publication: {
			name: str(site.name),
			description: typeof site.description === 'string' ? site.description : undefined,
			icon: icon.$type === 'blob' ? (icon as never) : undefined,
			url: siteCanonicalUrl(site),
			preferences: { profilePosition: position ?? 'side', hideProfileSection: !position }
		},
		profile,
		additionalData,
		pronouns: formatPronouns(identity.pronounsRecord, profile),
		pronounsRecord: identity.pronounsRecord,
		updatedAt: Date.parse(str(page.updatedAt) ?? '') || Date.now(),
		version: 1
	};

	const name = legacy.publication.name || profile.displayName || handle;
	const title = documentTitle ?? str(page.title);
	const siteCanonical = siteCanonicalUrl(site);
	const view = {
		did,
		handle,
		migrated,
		base,
		title: title ? `${title} · ${name}` : name,
		description:
			str(page.description) ?? legacy.publication.description ?? profile.description ?? '',
		icon:
			(legacy.publication.icon
				? getCDNImageBlobUrl({ did, blob: legacy.publication.icon as never })
				: undefined) ?? profile.avatar,
		canonical:
			canonical ?? (siteCanonical ? siteCanonical + (path === '/' ? '' : path) : undefined),
		theme: resolveTheme(site.theme, page.theme),
		navigation,
		sections,
		empty: all.length === 0 && path === '/' && !migrated
	};
	return { view, data: legacy };
}
