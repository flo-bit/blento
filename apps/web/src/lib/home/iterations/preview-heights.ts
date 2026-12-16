/**
 * How tall a Cards section is, for both of its arrangements. The published renderer keeps room for
 * the wide one until the browser has measured the page; on a phone the next section would lie over
 * the cards until then. Here the room follows the same container query as the cells themselves.
 */
import type { Leaf, ViewNode } from '#lib/page/types.ts';

const COLUMNS = 8;

export function heightCss(nodes: ViewNode[], scope: string) {
	return nodes
		.flatMap((node) => {
			if (node.type !== 'grid' || !node.placed || node.board || !/^[\w-]+$/.test(node.id))
				return [];
			const rows = (bottom: (item: Leaf['item']) => number) =>
				`${(Math.max(0, ...node.children.map(({ item }) => bottom(item))) / COLUMNS) * 100}cqw`;
			const room = `${scope} [id='${node.id}'] > div:last-child`;
			const phone = rows((item) => item.mobileY + item.mobileH);
			const wide = node.width === 'narrow' ? phone : rows((item) => item.y + item.h);
			// Over the height the renderer writes on the element.
			return [
				`${room} {height: ${phone} !important;}`,
				`@container grid (width >= 42rem) {${room} {height: ${wide} !important;}}`
			];
		})
		.join('\n');
}
