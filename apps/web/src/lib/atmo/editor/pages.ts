/**
 * The pages of a site as the Multipage editor manages them (docs/phase-2.md, PR 9): adding,
 * deleting and renaming pages, their paths, the home page, `site.navigation`, and item pages for a
 * list of posts (`/blog/:rkey`, decision 51). Everything here writes into the editor's document
 * (`tree.ts`) and nothing else; the save writes it (`write/save.ts`). Pure: no network, no clock
 * (new record keys come from the caller).
 */
import { isActorIdentifier } from '@atcute/lexicons/syntax';
import { isValidPath } from '@atmo-dev/kit/page';
import { isSafeUri } from '@atmo-dev/kit/page';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import {
	BENTO_COLUMNS,
	PAGE,
	SITE,
	profileNode,
	sectionsOf,
	type EditorDoc,
	type PageDoc
} from './tree.ts';

type Data = Record<string, unknown>;

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value.trim() !== '' ? value : undefined;
const typeOf = (value: unknown) => obj(value).$type;

export const pageUri = (doc: EditorDoc, rkey: string) => `at://${doc.did}/${PAGE}/${rkey}`;
export const siteUri = (doc: EditorDoc) => `at://${doc.did}/${SITE}/self`;
const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

export const isHome = (doc: EditorDoc, page: PageDoc) =>
	String(doc.site.value.home) === pageUri(doc, page.rkey);

export const pathOf = (page: PageDoc): string | undefined => str(page.value.path);

/** A path with a parameter: an item page. */
export const isItemPath = (path: unknown): boolean =>
	typeof path === 'string' && path.split('/').some((part) => part.startsWith(':'));

export const isItemPage = (page: PageDoc) => isItemPath(page.value.path);

// ---------------------------------------------------------------------------------------------
// Paths

/**
 * First path segments the app serves itself where a site lives at `/` (a custom domain or a free
 * subdomain). App routes win there, so a page at one of these could never be reached: refused.
 */
export const RESERVED_SEGMENTS: ReadonlySet<string> = new Set([
	'p',
	'edit',
	'api',
	'login',
	'oauth',
	'oauth-client-metadata.json',
	'xrpc',
	'healthz',
	'.well-known',
	'_app',
	'og-new.png',
	'og-default.png',
	'og-default.svg',
	'refresh',
	'embed-test',
	'imprint',
	'privacy',
	'terms',
	'favicon.ico',
	'robots.txt',
	// Static folders.
	'atmo',
	'dino',
	'embed',
	'home'
]);

/** The app's routes under an account (`/<handle>/edit`): taken wherever a site is served. */
const ACTOR_ROUTES: ReadonlySet<string> = new Set([
	'edit',
	'blog',
	'event',
	'refresh',
	'og-new.png',
	'.well-known'
]);

/**
 * App routes that shadow a page on a site's own domain (a custom domain or subdomain), refused
 * with everything under them: the old blog (`/blog`, `/blog/new`, `/blog/<rkey>`; it stays until
 * its posts have a new home, docs/legacy-editor-removal.md) and the event pages (`/event/create`,
 * `/event/r/<rkey>`). Under `/p/<handle>` the page would show; on its own domain it would not.
 * Stored paths there are kept (`pageProblems`).
 */
const SHADOWED_PATHS: readonly { path: string; by: string }[] = [
	{ path: '/blog', by: 'the old blog pages' },
	{ path: '/event/create', by: 'the event pages' },
	{ path: '/event/r', by: 'the event pages' }
];

/** The app route that shadows `path` on a site's own domain, if one does. */
function shadowedBy(path: string) {
	const lower = path.toLowerCase();
	return SHADOWED_PATHS.find((entry) => lower === entry.path || lower.startsWith(`${entry.path}/`));
}

/** `about`, `/about/`, ` About ` → `/about`. Keeps parameters. */
export function cleanPath(input: string): string {
	const trimmed = input.trim().replace(/\s+/g, '-');
	const joined = `/${trimmed}`.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
	return joined === '' ? '/' : joined;
}

/** A path for a title: `My Projects!` → `/my-projects`. */
export function slugify(title: string): string {
	const slug = title
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9._~-]+/g, '-')
		.replace(/^[-.]+|[-.]+$/g, '')
		.slice(0, 64);
	return slug ? `/${slug}` : '';
}

/** Two paths that route the same requests: parameter names do not matter. */
const shape = (path: string) =>
	path
		.split('/')
		.map((part) => (part.startsWith(':') ? ':' : part.toLowerCase()))
		.join('/');

export interface PathCheck {
	/** Why this path cannot be used; undefined when it can. */
	error?: string;
}

/**
 * Whether `path` can be the path of `page` (a page of `doc`, or a new one when undefined). The
 * format's grammar (`isValidPath`), no `.`/`..` segments, no reserved first segment, and no other
 * page at the same path. `item`: the page is an item page and its path needs one parameter.
 */
export function checkPath(
	doc: EditorDoc,
	path: string,
	options: { page?: PageDoc; item?: boolean } = {}
): PathCheck {
	const { page, item = false } = options;
	if (path === '/') {
		return page && isHome(doc, page) ? {} : { error: 'That is the home page’s address.' };
	}
	if (path.length > 512) return { error: 'That address is too long.' };
	const segments = path.split('/').slice(1);
	if (
		!isValidPath(path) ||
		segments.some((part) => part === '.' || part === '..' || part === ':')
	) {
		return { error: 'Use letters, numbers, - . _ and ~, separated by /.' };
	}
	const params = segments.filter((part) => part.startsWith(':')).length;
	if (item && params !== 1) return { error: 'A post page’s address needs one :rkey part.' };
	if (!item && params) return { error: 'An address cannot contain “:”.' };
	if (segments[0].startsWith(':')) return { error: 'Start the address with a word, like /blog.' };
	const first = segments[0].toLowerCase();
	if (RESERVED_SEGMENTS.has(first)) return { error: `/${first} is taken by atmo.page.` };
	// `/<handle>/edit` and the like: the app's routes for an account, whatever the host.
	if (
		segments.length > 1 &&
		isActorIdentifier(segments[0]) &&
		ACTOR_ROUTES.has(segments[1].toLowerCase())
	) {
		return { error: `/${segments[0]}/${segments[1]} is taken by atmo.page.` };
	}
	const taken = doc.pages.find(
		(other) =>
			other !== page &&
			!isHome(doc, other) &&
			typeof other.value.path === 'string' &&
			shape(other.value.path) === shape(path)
	);
	if (taken) return { error: `${titleOf(doc, taken)} is already at ${taken.value.path}.` };
	const shadowed = shadowedBy(path);
	if (shadowed) return { error: `${shadowed.path} is still taken by ${shadowed.by}.` };
	return {};
}

/** Each page's path as loaded: a stored path is never refused later, only a changed one. */
const loadedPaths = new WeakMap<PageDoc, unknown>();

export function markPaths(doc: EditorDoc): void {
	for (const page of doc.pages) loadedPaths.set(page, page.value.path);
}

/**
 * Problems with the pages as they would be saved; empty when the site can be saved. Paths as they
 * were loaded (`markPaths`) are kept whatever they are: the renderer already copes with them.
 */
export function pageProblems(doc: EditorDoc): string[] {
	const problems: string[] = [];
	for (const page of doc.pages) {
		if (isHome(doc, page)) continue;
		const path = page.value.path;
		if (loadedPaths.has(page) && loadedPaths.get(page) === path) continue;
		// A page without a path is allowed by the format (not routable); this editor keeps it.
		if (path === undefined) continue;
		const { error } = checkPath(doc, String(path), { page, item: isItemPath(path) });
		if (error) problems.push(`${titleOf(doc, page)}: ${error}`);
	}
	return problems;
}

// ---------------------------------------------------------------------------------------------
// Titles

/** How the editor names a page. */
export function titleOf(doc: EditorDoc, page: PageDoc): string {
	const title = str(page.value.title);
	if (title) return title;
	if (isHome(doc, page)) return 'Home';
	if (isItemPage(page)) return 'Post page';
	const path = pathOf(page);
	return path ? path.slice(1) : 'Untitled';
}

export function setTitle(page: PageDoc, title: string): void {
	const value = title.trim();
	if (value) page.value.title = Array.from(value).slice(0, 128).join('');
	else delete page.value.title;
}

// ---------------------------------------------------------------------------------------------
// Adding and deleting pages

/** A page kind a new page can start as: its `preset` and its first sections. */
export interface PageKind {
	id: string;
	preset: string;
	label: string;
	sections: () => AnyNode[];
	/** A list of posts whose posts open on a page of their own (`/blog/:rkey`). */
	posts?: boolean;
}

const grid = (): AnyNode => ({
	id: 'grid',
	kind: 'container',
	preset: 'grid',
	layout: {
		$type: 'page.atmo.layout#grid',
		default: { columns: BENTO_COLUMNS },
		wide: { columns: BENTO_COLUMNS },
		rows: 'square'
	},
	children: []
});

const DOCUMENT = 'site.standard.document';

/** The owner's posts (`site.standard.document`), newest first: what `migrate()` makes of a blog card. */
const postList = (): AnyNode => ({
	id: 'posts',
	kind: 'container',
	preset: 'list',
	layout: { $type: 'page.atmo.layout#flow' },
	inputs: [
		{ name: 'main', source: { $type: 'page.atmo.source#repoRecords', collection: DOCUMENT } }
	],
	generatedChildren: { input: 'main', binding: { $type: 'page.atmo.binding#documents' } },
	style: { width: 'narrow' }
});

/**
 * What a new page can start as: the editor's three kinds (`stack.ts`), and Posts (`preset: list`),
 * a page of sections listing the owner's posts, each post on its own page. A Bento page starts with an empty grid; a
 * Links or Sections page starts empty, and its editor adds a links column or a section with the
 * first one.
 */
export const PAGE_KINDS: PageKind[] = [
	{ id: 'bento', preset: 'bento', label: 'Bento', sections: () => [grid()] },
	{ id: 'links', preset: 'links', label: 'Links', sections: () => [] },
	{ id: 'sections', preset: 'sections', label: 'Sections', sections: () => [] },
	{ id: 'posts', preset: 'list', label: 'Posts', sections: () => [postList()], posts: true }
];

/** What the first page of a site can be: a page kind, or a site of several pages. */
export const FIRST_KINDS = [
	{ id: 'bento', label: 'Bento', description: 'Cards on a grid' },
	{ id: 'links', label: 'Links', description: 'A column of links' },
	{ id: 'sections', label: 'Sections', description: 'Text, links, cards and lists' },
	{ id: 'posts', label: 'Posts', description: 'Your blog posts' },
	{ id: 'multipage', label: 'Several pages', description: 'A home page and more, with a menu' }
] as const;
export type FirstKind = (typeof FIRST_KINDS)[number]['id'];

/**
 * Starts a site that has nothing stored (`doc.blank`): the home page becomes the chosen kind. A
 * site of several pages starts with a Bento home page; its next pages are added in the pages
 * panel. Every kind but Bento has its profile on top. `itemRkey`: a fresh TID for the post page
 * of a Posts page.
 */
export function startSite(doc: EditorDoc, kind: FirstKind, itemRkey?: string): void {
	if (!doc.blank) throw new Error('This site has pages already.');
	const page = doc.pages[0];
	const start = PAGE_KINDS.find((entry) => entry.id === kind) ?? PAGE_KINDS[0];
	page.value.preset = start.preset;
	if (start.id !== 'bento') {
		page.value.sections = [profileNode('top'), ...start.sections()];
	}
	if (start.posts && itemRkey) {
		for (const list of postLists(page)) openPostsHere(doc, page, list, itemRkey);
	}
	delete doc.blank;
}

export interface NewPage {
	title: string;
	path: string;
	/** `PageKind.id`; Bento when absent. */
	kind?: string;
	/** Add it to the navigation (default true). */
	navigation?: boolean;
}

/**
 * Adds a page. `rkey` is a fresh TID from the caller. Throws on a path `checkPath` refuses.
 * A first extra page also puts the home page into the navigation, so the header can lead back.
 */
export function addPage(
	doc: EditorDoc,
	input: NewPage,
	rkey: string,
	/** A second fresh TID, for the item page of a Posts page. */
	itemRkey?: string
): PageDoc {
	const check = checkPath(doc, input.path);
	if (check.error) throw new Error(check.error);
	if (doc.pages.some((page) => page.rkey === rkey)) throw new Error('duplicate record key');
	const kind = PAGE_KINDS.find((entry) => entry.id === input.kind) ?? PAGE_KINDS[0];
	const page: PageDoc = {
		rkey,
		key: rkey,
		cid: null,
		value: {
			$type: PAGE,
			site: siteUri(doc),
			path: input.path,
			preset: kind.preset,
			sections: kind.sections()
		}
	};
	setTitle(page, input.title);
	doc.pages.push(page);
	if (kind.posts && itemRkey) {
		for (const list of postLists(page)) openPostsHere(doc, page, list, itemRkey);
	}
	if (input.navigation !== false) {
		const items = navigationOf(doc);
		const home = doc.pages.find((entry) => isHome(doc, entry));
		if (!items.length && home) items.push({ label: 'Home', uri: pageUri(doc, home.rkey) });
		items.push({ label: navLabel(titleOf(doc, page)), uri: pageUri(doc, rkey) });
		setNavigation(doc, items);
	}
	return page;
}

/**
 * The post pages only this page's lists open on: deleting the page deletes them too.
 */
export function companionsOf(doc: EditorDoc, page: PageDoc): PageDoc[] {
	return doc.pages.filter(
		(other) =>
			other !== page &&
			isItemPage(other) &&
			listsOpeningOn(doc, other).length > 0 &&
			listsOpeningOn(doc, other).every((entry) => entry.page === page)
	);
}

/**
 * Deletes a page from the document, with the post pages only its lists opened on. The records
 * are deleted by the save, after the site record and every page that pointed at them no longer do
 * (`write/save.ts`). The home page cannot be deleted. Returns the pages that changed because they
 * referred to it (lists that opened posts there).
 */
export function deletePage(doc: EditorDoc, rkey: string): PageDoc[] {
	const page = doc.pages.find((entry) => entry.rkey === rkey);
	if (!page) return [];
	if (isHome(doc, page)) throw new Error('The home page cannot be deleted.');
	const companions = companionsOf(doc, page);
	const changed = removePage(doc, page);
	for (const companion of companions) removePage(doc, companion);
	return changed.filter((entry) => doc.pages.includes(entry));
}

function removePage(doc: EditorDoc, page: PageDoc): PageDoc[] {
	const rkey = page.rkey;
	const uri = pageUri(doc, rkey);
	doc.pages = doc.pages.filter((entry) => entry !== page);
	doc.todo = doc.todo.filter((task) => task.page !== page.key);
	(doc.deleted ??= []).push({ rkey, cid: page.cid });
	const items = navigationOf(doc);
	if (items.some((item) => item.uri === uri)) {
		setNavigation(
			doc,
			items.filter((item) => item.uri !== uri)
		);
	}
	const changed: PageDoc[] = [];
	for (const other of doc.pages) {
		let touched = false;
		for (const list of postLists(other)) {
			const binding = obj(obj(list.generatedChildren).binding);
			if (binding.itemPage === uri) {
				delete binding.itemPage;
				touched = true;
			}
		}
		if (touched) changed.push(other);
	}
	return changed;
}

/**
 * Links on the site's other pages that open `page` (`content#link` to its record): they would lead
 * nowhere once it is deleted. Each as the page it is on and the link's title.
 */
export function linksTo(doc: EditorDoc, page: PageDoc): { page: PageDoc; title?: string }[] {
	const uri = pageUri(doc, page.rkey);
	const out: { page: PageDoc; title?: string }[] = [];
	const walk = (on: PageDoc, nodes: unknown) => {
		if (!Array.isArray(nodes)) return;
		for (const node of nodes as AnyNode[]) {
			const content = obj(node.content);
			if (typeOf(content) === 'page.atmo.content#link' && content.uri === uri) {
				out.push({ page: on, title: str(content.title) });
			}
			walk(on, node.children);
		}
	};
	for (const other of doc.pages) if (other !== page) walk(other, other.value.sections);
	return out;
}

/**
 * Makes `rkey` the home page. The home page is served at `/` whatever its path says, so the new
 * home keeps its path and the old one takes it: every state a save can stop in routes. Before the
 * site record is written the old home is still served at `/` and the new one at its own path;
 * after, the new home is at `/` and the old one where the new one was.
 */
export function setHome(doc: EditorDoc, rkey: string): void {
	const next = doc.pages.find((entry) => entry.rkey === rkey);
	if (!next || isHome(doc, next)) return;
	if (isItemPage(next)) throw new Error('A post page cannot be the home page.');
	const before = doc.pages.find((entry) => isHome(doc, entry));
	const path = next.value.path;
	if (before) {
		if (typeof path === 'string' && path !== '/') before.value.path = path;
		else before.value.path = uniquePath(doc, '/home', before);
		// The site name stands in for a missing title on the home page only.
		if (!str(before.value.title)) before.value.title = 'Home';
	}
	doc.site.value.home = pageUri(doc, rkey);
	// The home page is first in the editor's list.
	doc.pages = [next, ...doc.pages.filter((entry) => entry !== next)];
}

/** `base`, or `base-2`, `base-3`, … whichever no other page has. */
export function uniquePath(doc: EditorDoc, base: string, page?: PageDoc): string {
	let path = base;
	for (let n = 2; checkPath(doc, path, { page }).error; n++) path = `${base}-${n}`;
	return path;
}

// ---------------------------------------------------------------------------------------------
// Navigation

export interface NavEntry {
	label: string;
	uri: string;
}

export const NAV_MAX = 32;
const LABEL_MAX = 64;

const navLabel = (label: string) => Array.from(label.trim()).slice(0, LABEL_MAX).join('');

/** `site.navigation` as stored (a copy); entries without a label or URI are dropped. */
export function navigationOf(doc: EditorDoc): NavEntry[] {
	const items = Array.isArray(doc.site.value.navigation) ? doc.site.value.navigation : [];
	return (items as Data[]).flatMap((item) => {
		const label = typeof item.label === 'string' ? item.label : undefined;
		const uri = typeof item.uri === 'string' ? item.uri : undefined;
		return label !== undefined && uri !== undefined ? [{ ...item, label, uri }] : [];
	});
}

/** Writes the navigation; an empty one is removed (no header). */
export function setNavigation(doc: EditorDoc, items: NavEntry[]): void {
	if (items.length > NAV_MAX) throw new Error(`At most ${NAV_MAX} menu items.`);
	if (items.length) doc.site.value.navigation = items.map((item) => ({ ...item }));
	else delete doc.site.value.navigation;
}

/** The page a navigation entry opens, if it is one of this site's. */
export function navPage(doc: EditorDoc, item: NavEntry): PageDoc | undefined {
	if (!item.uri.startsWith(`at://${doc.did}/${PAGE}/`)) return undefined;
	return doc.pages.find((page) => page.rkey === rkeyOf(item.uri));
}

/** Whether a page can be in the menu: it has an address that is not an item page. */
export const canNavigate = (doc: EditorDoc, page: PageDoc) =>
	isHome(doc, page) || (typeof page.value.path === 'string' && !isItemPage(page));

export const inNavigation = (doc: EditorDoc, page: PageDoc) =>
	navigationOf(doc).some((item) => item.uri === pageUri(doc, page.rkey));

/** Shows or hides a page in the menu. A page that is shown goes last. */
export function toggleNavigation(doc: EditorDoc, page: PageDoc, show: boolean): void {
	const uri = pageUri(doc, page.rkey);
	const items = navigationOf(doc).filter((item) => item.uri !== uri);
	if (show) {
		if (!canNavigate(doc, page)) throw new Error('This page has no address of its own.');
		items.push({ label: navLabel(titleOf(doc, page)), uri });
	}
	setNavigation(doc, items);
}

/**
 * An external link for the menu, or why it cannot be one. Bare domains get `https://`; only web
 * links are taken (the header opens `https:` and `http:` only), and they pass the write step's
 * link check (`isSafeUri`).
 */
export function externalLink(input: string): { uri?: string; error?: string } {
	let value = input.trim();
	if (!value) return { error: 'Enter a link.' };
	if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return { error: 'That is not a link.' };
	}
	if (
		!['https:', 'http:'].includes(url.protocol) ||
		!isSafeUri(value) ||
		!url.hostname.includes('.')
	) {
		return { error: 'Use a web address, like https://example.com.' };
	}
	return { uri: value };
}

export function addExternal(doc: EditorDoc, label: string, input: string): string | undefined {
	const { uri, error } = externalLink(input);
	if (error || !uri) return error;
	const items = navigationOf(doc);
	if (items.length >= NAV_MAX) return `At most ${NAV_MAX} menu items.`;
	const name = navLabel(label) || new URL(uri).hostname.replace(/^www\./, '');
	setNavigation(doc, [...items, { label: name, uri }]);
}

export function moveNavigation(doc: EditorDoc, from: number, to: number): void {
	const items = navigationOf(doc);
	if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return;
	const [item] = items.splice(from, 1);
	items.splice(to, 0, item);
	setNavigation(doc, items);
}

export function renameNavigation(doc: EditorDoc, index: number, label: string): void {
	const items = navigationOf(doc);
	if (!items[index]) return;
	items[index] = { ...items[index], label: navLabel(label) };
	setNavigation(doc, items);
}

export function removeNavigation(doc: EditorDoc, index: number): void {
	setNavigation(
		doc,
		navigationOf(doc).filter((_, at) => at !== index)
	);
}

/** Navigation problems that stop a save: empty labels, pages that are gone. */
export function navigationProblems(doc: EditorDoc): string[] {
	const problems: string[] = [];
	navigationOf(doc).forEach((item, index) => {
		if (!item.label.trim()) problems.push(`menu item ${index + 1} has no name`);
		if (item.uri.startsWith('at://') && !navPage(doc, item)) {
			problems.push(`menu item “${item.label}” opens a page that is gone`);
		}
	});
	return problems;
}

// ---------------------------------------------------------------------------------------------
// Item pages: a list of posts whose entries open on a page of this site

/** Lists of `site.standard.document` records on a page, at any depth (a list card in a grid). */
export function postLists(page: PageDoc): AnyNode[] {
	const out: AnyNode[] = [];
	const walk = (nodes: AnyNode[]) => {
		for (const node of nodes) {
			const binding = obj(obj(node.generatedChildren).binding);
			const source = obj(
				(Array.isArray(node.inputs) ? (node.inputs as Data[]) : []).find(
					(input) => input.name === obj(node.generatedChildren).input
				)?.source
			);
			if (
				typeOf(binding) === 'page.atmo.binding#documents' &&
				typeOf(source) === 'page.atmo.source#repoRecords' &&
				source.collection === DOCUMENT &&
				!source.repo
			) {
				out.push(node);
			}
			if (Array.isArray(node.children)) walk(node.children);
		}
	};
	walk(sectionsOf(page.value));
	return out;
}

const documentNode = (node: AnyNode | undefined) => {
	const context = obj(obj(node?.content).context);
	return typeOf(node?.content) === 'page.atmo.content#recordRef' &&
		typeOf(context) === 'page.atmo.source#routeRecord' &&
		context.collection === DOCUMENT
		? node
		: undefined;
};

/** The node of an item page that shows the post of its address. */
export const itemNode = (page: PageDoc): AnyNode | undefined =>
	sectionsOf(page.value).map(documentNode).find(Boolean);

/** The item page a list opens its posts on, if it is one of this site's pages. */
export function itemPageOf(doc: EditorDoc, list: AnyNode): PageDoc | undefined {
	const uri = obj(obj(list.generatedChildren).binding).itemPage;
	return typeof uri === 'string'
		? doc.pages.find((page) => pageUri(doc, page.rkey) === uri)
		: undefined;
}

/** The lists that open their posts on `page`. */
export function listsOpeningOn(doc: EditorDoc, page: PageDoc): { page: PageDoc; list: AnyNode }[] {
	const uri = pageUri(doc, page.rkey);
	return doc.pages.flatMap((other) =>
		postLists(other)
			.filter((list) => obj(obj(list.generatedChildren).binding).itemPage === uri)
			.map((list) => ({ page: other, list }))
	);
}

/** The look of an item page: how wide the post is, and whether the profile is on top. */
export interface ItemLook {
	width: 'narrow' | 'wide';
	profile: boolean;
}

export function readItemLook(page: PageDoc): ItemLook {
	const node = itemNode(page);
	return {
		width: obj(node?.style).width === 'narrow' ? 'narrow' : 'wide',
		profile: sectionsOf(page.value).some(
			(section) => typeOf(section.content) === 'page.atmo.content#profile'
		)
	};
}

export function writeItemLook(page: PageDoc, look: ItemLook): void {
	const node = itemNode(page);
	if (node) {
		const style = { ...obj(node.style) };
		if (look.width === 'narrow') style.width = 'narrow';
		else delete style.width;
		if (Object.keys(style).length) node.style = style;
		else delete node.style;
	}
	const sections = sectionsOf(page.value);
	const isProfile = (section: AnyNode) => typeOf(section.content) === 'page.atmo.content#profile';
	const has = sections.some(isProfile);
	if (look.profile && !has) {
		page.value.sections = [
			{
				id: sections.some((section) => section.id === 'profile') ? 'profile-2' : 'profile',
				kind: 'leaf',
				preset: 'profile',
				content: { $type: 'page.atmo.content#profile' },
				presentation: { $type: 'page.atmo.presentation#profile', position: 'top' }
			},
			...sections
		];
	} else if (!look.profile && has) {
		page.value.sections = sections.filter((section) => !isProfile(section));
	}
}

/** Where a new item page for posts listed on `page` goes: `/blog` → `/blog/:rkey`. */
export function itemPathFor(doc: EditorDoc, page: PageDoc): string {
	const base = isHome(doc, page) || !pathOf(page) || isItemPage(page) ? '/posts' : pathOf(page)!;
	let path = `${base}/:rkey`;
	for (let n = 2; checkPath(doc, path, { item: true }).error; n++) path = `${base}-${n}/:rkey`;
	return path;
}

/**
 * Lets the posts of `list` (a list on `page`) open on this site. Uses the item page another list
 * already opens on, or makes one (`rkey`: a fresh TID from the caller). Returns the item page.
 */
export function openPostsHere(doc: EditorDoc, page: PageDoc, list: AnyNode, rkey: string): PageDoc {
	const binding = obj(obj(list.generatedChildren).binding);
	const existing = itemPageOf(doc, list);
	const item =
		existing ??
		((): PageDoc => {
			const created: PageDoc = {
				rkey,
				key: rkey,
				cid: null,
				value: {
					$type: PAGE,
					site: siteUri(doc),
					path: itemPathFor(doc, page),
					preset: 'sections',
					sections: [
						{
							id: 'document',
							kind: 'leaf',
							content: {
								$type: 'page.atmo.content#recordRef',
								context: {
									$type: 'page.atmo.source#routeRecord',
									param: 'rkey',
									collection: DOCUMENT
								}
							},
							style: { width: 'narrow' }
						}
					]
				}
			};
			doc.pages.push(created);
			return created;
		})();
	binding.itemPage = pageUri(doc, item.rkey);
	(list.generatedChildren as Data).binding = binding;
	return item;
}

/** Lets the posts of `list` open where they are published again. */
export function openPostsElsewhere(list: AnyNode): void {
	const binding = obj(obj(list.generatedChildren).binding);
	delete binding.itemPage;
}
