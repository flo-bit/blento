/** Page routing for a `page.atmo` site (decision 51). Pure. */

export interface PageEntry {
	uri: string;
	value: Record<string, unknown>;
}

const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

export const hasParam = (path: unknown): boolean => typeof path === 'string' && path.includes('/:');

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
	const sorted = [...pages].sort((a, b) => (rkeyOf(a.uri) < rkeyOf(b.uri) ? -1 : 1));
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
	const path = pages.find((entry) => entry.uri === uri)?.value.path;
	return typeof path === 'string' && !hasParam(path) ? sitePath(base, path) : undefined;
}

/** The item page's path with its parameter filled in. */
export function itemHref(
	pages: PageEntry[],
	base: string,
	itemPage: unknown,
	rkey: string
): string | undefined {
	const path = pages.find((entry) => entry.uri === itemPage)?.value.path;
	if (!hasParam(path)) return undefined;
	return sitePath(base, String(path).replace(/:[A-Za-z][A-Za-z0-9]*/, encodeURIComponent(rkey)));
}
