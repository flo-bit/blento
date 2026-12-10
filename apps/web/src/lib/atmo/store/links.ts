/** The site's own paths a rendered page links to: navigation, page links, list item pages. */
import type { AtmoView, ViewNode } from '#lib/page/types.ts';

export function siteLinks(view: AtmoView): string[] {
	const out = new Set<string>();
	const add = (value: string | undefined) => {
		const href = safePath(value);
		// A path of this site: under its base (`/p/<handle>`), or at the root on its own host.
		if (!href) return;
		if (view.base && href !== view.base && !href.startsWith(`${view.base}/`)) return;
		out.add(href);
	};
	for (const item of view.navigation) if (!item.external) add(item.href);
	const walk = (nodes: ViewNode[]) => {
		for (const node of nodes) {
			if (node.type === 'profile') continue;
			if (node.type !== 'leaf') {
				walk(node.children);
				continue;
			}
			const href = node.item.cardData.href;
			if (typeof href === 'string') add(href);
			if (node.body.kind === 'list') {
				for (const entry of node.body.entries)
					if (entry.kind === 'link' && entry.internal) add(entry.href);
			}
			if (node.body.kind === 'document') add(node.body.document?.back?.href);
		}
	};
	walk(view.sections);
	return [...out].sort();
}

/**
 * A same-origin path without query or fragment, or undefined when it could lead anywhere else:
 * `.`/`..` segments (also percent-encoded), backslashes, encoded slashes, or anything a URL parser
 * would change. A store render of `/p/<h>/../bob` would otherwise be another site.
 */
export function safePath(href: string | undefined): string | undefined {
	if (!href || !href.startsWith('/') || href.startsWith('//')) return undefined;
	const path = href.split('#')[0].split('?')[0];
	if (/[\\\s]|%2f|%5c/i.test(path)) return undefined;
	let decoded: string;
	try {
		decoded = decodeURIComponent(path);
	} catch {
		return undefined;
	}
	if (decoded.split('/').some((segment) => segment === '.' || segment === '..')) return undefined;
	if (path.split('/').some((segment) => /^(\.|%2e){1,2}$/i.test(segment))) return undefined;
	if (new URL(path, 'https://x.invalid').pathname !== path) return undefined;
	return path;
}
