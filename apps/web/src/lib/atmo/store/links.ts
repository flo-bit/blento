/** The site's own paths a rendered page links to: navigation, page links, list item pages. */
import type { AtmoView, ViewNode } from '../types.ts';

export function siteLinks(view: AtmoView): string[] {
	const out = new Set<string>();
	const add = (href: string | undefined) => {
		// A path of this site: under its base (`/p/<handle>`), or at the root on its own host.
		if (!href || !href.startsWith('/') || href.startsWith('//')) return;
		if (view.base && href !== view.base && !href.startsWith(`${view.base}/`)) return;
		out.add(href.split('#')[0].split('?')[0]);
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
