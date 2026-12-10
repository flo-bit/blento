/**
 * Loads a site for the `page.atmo` editor: the records as stored (or as `migrate()` gives them
 * for a site without `page.atmo.site/self`), with their CIDs, plus the rendered view for
 * everything the editor shows read-only. Always read from the owner's PDS, never from the index:
 * what is edited here is written back.
 */
import type { Did } from '@atcute/lexicons';
import { error } from '@sveltejs/kit';
import { isPlaceholderTile, migrate } from '@blento/legacy-migrate';
import { getClient, getPDS } from '#lib/atproto/methods.ts';
import type { CacheService } from '#lib/helpers/cache.ts';
import type { WebsiteData } from '#lib/types.ts';
import { isPlaced, type AnyNode } from '#lib/page/bridge/item.ts';
import type { AtmoView } from '#lib/page/types.ts';
import { ReadError, strictReader, type Reader } from '../read.server.ts';
import { legacyRecords, loadView } from '../view.server.ts';
import { repairGrid } from '../repair.ts';
import {
	PAGE,
	SITE,
	docFromMigration,
	emptyDoc,
	sectionsOf,
	type EditorDoc,
	type PageDoc
} from './tree.ts';

type Data = Record<string, unknown>;
const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

function walk(nodes: AnyNode[], visit: (node: AnyNode) => void): void {
	for (const node of nodes) {
		visit(node);
		if (Array.isArray(node.children)) walk(node.children, visit);
	}
}

/** True when a page holds a tile whose record is not published yet (`TILES` in the format). */
export function hasPlaceholderTile(pages: { value: Data }[]): boolean {
	let found = false;
	for (const page of pages) {
		walk(sectionsOf(page.value), (node) => {
			if (isPlaceholderTile((node.content as Data | undefined)?.uri)) found = true;
		});
	}
	return found;
}

async function storedDoc(did: Did, read: Reader): Promise<EditorDoc | null> {
	const site = await read.get(SITE, 'self');
	if (!site) return null;
	// A site record this editor cannot read must not be taken for "no site" and migrated over.
	if (typeof site.value?.home !== 'string') throw new ReadError('page.atmo.site/self has no home');
	const siteUri = `at://${did}/${SITE}/self`;
	const homeKey = rkeyOf(site.value.home);
	const pages: PageDoc[] = (await read.list(PAGE))
		.filter((record) => record.value.site === siteUri)
		.map((record) => ({
			rkey: rkeyOf(record.uri),
			key: rkeyOf(record.uri),
			cid: record.cid ?? null,
			value: record.value
		}))
		// The page being edited first.
		.sort((a, b) => Number(b.rkey === homeKey) - Number(a.rkey === homeKey));
	if (pages[0]?.rkey !== homeKey) {
		// Not among the site's pages: read it by key, in case it names another site record.
		const home = await read.get(PAGE, homeKey);
		pages.unshift({
			rkey: homeKey,
			key: homeKey,
			cid: home?.cid ?? null,
			// The home page is gone: an empty one takes its place with the next save.
			value: home?.value ?? {
				$type: PAGE,
				site: siteUri,
				path: '/',
				preset: 'bento',
				sections: []
			}
		});
	}
	return {
		did,
		migrated: true,
		site: { cid: site.cid ?? null, value: site.value },
		pages,
		todo: []
	};
}

/**
 * The records the editor works on, or null when this site has to stay with the legacy editor for
 * now: a legacy card type without a mapping, or a dino/tetris card (their tiles are not published,
 * and a placeholder URI must never be written).
 *
 * Throws a `ReadError` when the PDS could not answer: a failed read must never look like a site
 * without records, because the next save would write over what is stored.
 */
export async function loadDoc(did: Did, read?: Reader): Promise<EditorDoc | null> {
	read ??= strictReader(await getClient({ did }), did);
	const stored = await storedDoc(did, read);
	if (stored) return stored;
	const result = migrate(await legacyRecords(did, undefined, read));
	if (!result) return emptyDoc(did);
	if (result.unmapped.length || hasPlaceholderTile(result.pages)) return null;
	const doc = docFromMigration(did, result);
	// The repaired layout is what the renderer shows for a converted site, and what gets stored.
	for (const page of doc.pages) {
		for (const section of sectionsOf(page.value)) {
			const children = Array.isArray(section.children) ? section.children : [];
			if (
				(section.layout as Data | undefined)?.$type === 'page.atmo.layout#grid' &&
				children.length &&
				children.every(isPlaced)
			) {
				repairGrid(children);
			}
		}
	}
	return doc;
}

/**
 * Whether this account has a `page.atmo.site/self` record: its site renders from `page.atmo`, so
 * the legacy editor's records no longer show. Null when the PDS could not answer.
 */
export async function hasStoredSite(did: Did, read?: Reader): Promise<boolean | null> {
	try {
		read ??= strictReader(await getClient({ did }), did);
		return (await read.get(SITE, 'self')) !== null;
	} catch (cause) {
		console.warn('hasStoredSite:', cause);
		return null;
	}
}

/** How the page draws another page of the site, for that page's editor. */
export interface PageView {
	atmo: AtmoView;
	additionalData: WebsiteData['additionalData'];
}

/** At most this many other pages are drawn at load; the rest open without their read-only parts. */
const PAGE_VIEWS = 12;

export interface EditorData {
	data: WebsiteData;
	atmo: AtmoView;
	/** Every other page with a path (not item pages), by record key. */
	pageViews: Record<string, PageView>;
	editor: EditorDoc;
	/** The owner's PDS, for blobs the image CDN does not serve (SVG). */
	pds?: string;
}

export async function loadEditor(options: {
	did: Did;
	base: string;
	cache?: CacheService;
	platform?: App.Platform;
}): Promise<EditorData | null> {
	const editor = await loadDoc(options.did).catch((cause) => {
		console.warn('loadEditor:', cause);
		// No fallback to the legacy editor either: its saves would not show on a stored site.
		error(502, 'Your page could not be loaded. Reload to try again.');
	});
	if (!editor) return null;
	const pages = editor.pages.map((page) => ({
		uri: `at://${editor.did}/${PAGE}/${page.rkey}`,
		value: page.value
	}));
	const loaded = (home: string) => ({
		// Each page is drawn as if it were the home page: the same records, routed to it at `/`.
		site: { ...editor.site.value, home },
		pages,
		migrated: editor.migrated,
		todo: editor.todo,
		known: []
	});
	const others = editor.pages
		.slice(1)
		.filter((page) => typeof page.value.path === 'string' && !String(page.value.path).includes(':'))
		.slice(0, PAGE_VIEWS);
	const [{ view, data }, pds, ...views] = await Promise.all([
		loadView({ ...options, path: '/', loaded: loaded(String(editor.site.value.home)) }),
		getPDS(options.did).catch(() => undefined),
		...others.map((page) =>
			loadView({
				...options,
				path: '/',
				loaded: loaded(`at://${editor.did}/${PAGE}/${page.rkey}`)
			}).catch((cause) => {
				// A page that cannot be drawn opens without its read-only parts.
				console.warn('loadEditor: page view', page.rkey, cause);
				return undefined;
			})
		)
	]);
	const pageViews: Record<string, PageView> = {};
	others.forEach((page, index) => {
		const result = views[index];
		if (result) {
			pageViews[page.rkey] = { atmo: result.view, additionalData: result.data.additionalData };
		}
	});
	return { data, atmo: view, pageViews, editor, pds: pds?.replace(/\/$/, '') };
}
