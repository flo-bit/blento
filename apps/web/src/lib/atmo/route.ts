/** Page routing for a `page.atmo` site (decision 51). Pure. */

import { isValidPath } from '@blento/atmo-page';

export interface PageEntry {
	uri: string;
	value: Record<string, unknown>;
}

const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

export const hasParam = (path: unknown): boolean => typeof path === 'string' && path.includes('/:');

/** `isValidPath()` without `.`/`..` segments (a browser would resolve them elsewhere). */
const safePath = (path: string) =>
	isValidPath(path) && !path.split('/').some((part) => part === '.' || part === '..');

/**
 * Pages whose stored `path` is unusable (`javascript:…`, `//host`, anything `isValidPath()`
 * refuses) are not part of the site: they are never routed to or linked. The home page is served
 * at `/` whatever its own path says, so it stays.
 */
export function usablePages(pages: PageEntry[], home?: string): PageEntry[] {
	return pages.filter((entry) => {
		const path = entry.value.path;
		return entry.uri === home || path === undefined || (typeof path === 'string' && safePath(path));
	});
}

/** `/blog/` and `blog` both mean `/blog`. */
export function normalizePath(path: string | undefined): string {
	const trimmed = `/${path ?? ''}`.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
	return trimmed === '' ? '/' : trimmed;
}

/**
 * The page for a path. `home` is always served at `/`; static paths win over parameterised ones;
 * on a tie the lowest record key wins.
 */
export function route(
	pages: PageEntry[],
	home: string,
	path: string
): { page: PageEntry; params: Record<string, string> } | undefined {
	const sorted = usablePages(pages, home).sort((a, b) => (rkeyOf(a.uri) < rkeyOf(b.uri) ? -1 : 1));
	if (path === '/') {
		const page = sorted.find((entry) => entry.uri === home);
		return page && { page, params: {} };
	}
	const exact = sorted.find((entry) => entry.uri !== home && entry.value.path === path);
	if (exact) return { page: exact, params: {} };
	const segments = path.split('/');
	for (const page of sorted) {
		if (page.uri === home || !hasParam(page.value.path)) continue;
		const pattern = String(page.value.path).split('/');
		if (pattern.length !== segments.length) continue;
		const params: Record<string, string> = {};
		const matches = pattern.every((part, index) => {
			if (!part.startsWith(':')) return part === segments[index];
			params[part.slice(1)] = segments[index];
			return segments[index] !== '';
		});
		if (matches) return { page, params };
	}
	return undefined;
}

/**
 * Every path `route()` can serve: `/` and each usable page's own path (`/blog`, `/blog/:rkey`).
 * The page store tells a path the site does not have from one it has not stored yet with it.
 */
export function sitePaths(pages: PageEntry[], home: string): string[] {
	const out = new Set(['/']);
	for (const entry of usablePages(pages, home)) {
		if (entry.uri !== home && typeof entry.value.path === 'string') out.add(entry.value.path);
	}
	return [...out].sort();
}

/** A site path as a URL path under `base` (`/p/<handle>` or empty). */
export function sitePath(base: string, path: string): string {
	return path === '/' ? base || '/' : base + path;
}

/** Where a page record lives on this site; undefined for item pages and pages without a path. */
export function pageHref(
	pages: PageEntry[],
	home: string,
	base: string,
	uri: string
): string | undefined {
	if (uri === home) return sitePath(base, '/');
	const path = usablePages(pages, home).find((entry) => entry.uri === uri)?.value.path;
	return typeof path === 'string' && !hasParam(path) ? sitePath(base, path) : undefined;
}

/** The item page's path with its parameter filled in. */
export function itemHref(
	pages: PageEntry[],
	base: string,
	itemPage: unknown,
	rkey: string
): string | undefined {
	const path = usablePages(pages).find((entry) => entry.uri === itemPage)?.value.path;
	if (!hasParam(path)) return undefined;
	return sitePath(base, String(path).replace(/:[A-Za-z][A-Za-z0-9]*/, encodeURIComponent(rkey)));
}

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

/** Whether a list among `nodes` (at any depth) opens its posts on `itemPage`. */
const opensOn = (nodes: unknown, itemPage: string): boolean =>
	Array.isArray(nodes) &&
	(nodes as Data[]).some(
		(node) =>
			obj(obj(node.generatedChildren).binding).itemPage === itemPage ||
			opensOn(node.children, itemPage)
	);

/**
 * On an item page: the page whose list opens its posts there, as a link back to it. The list's own
 * page wins: the one whose path the item path starts with (`/blog` for `/blog/:rkey`), then any
 * other page, then the home page; by record key within each. Undefined when no page with an
 * address lists them.
 */
export function listOf(
	pages: PageEntry[],
	home: string,
	base: string,
	itemPage: string
): { href: string; label: string } | undefined {
	const usable = usablePages(pages, home);
	const itemPath = usable.find((entry) => entry.uri === itemPage)?.value.path;
	const prefix = (entry: PageEntry) =>
		typeof itemPath === 'string' &&
		typeof entry.value.path === 'string' &&
		itemPath.startsWith(`${entry.value.path}/`);
	const rank = (entry: PageEntry) => (entry.uri === home ? 2 : prefix(entry) ? 0 : 1);
	const sorted = usable
		.filter((entry) => entry.uri !== itemPage && opensOn(entry.value.sections, itemPage))
		.sort((a, b) => rank(a) - rank(b) || (rkeyOf(a.uri) < rkeyOf(b.uri) ? -1 : 1));
	for (const entry of sorted) {
		const href = pageHref(pages, home, base, entry.uri);
		if (!href) continue;
		const title = entry.value.title;
		const label = typeof title === 'string' && title.trim() ? title : 'Back';
		return { href, label: entry.uri === home && label === 'Back' ? 'Home' : label };
	}
	return undefined;
}
