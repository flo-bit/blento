import type { PageNode } from '@atmo-dev/kit/page';
import type { Leaf } from '#lib/page/types.ts';
import { isPhoto, splitSide } from '#lib/page/split.ts';

export const photoNode = (node: PageNode) => !splitSide(node.style) && isPhoto(node);
export const buttonNode = (node: PageNode) =>
	node.presentation?.$type === 'page.atmo.presentation#button';
export const photoLeaf = (leaf: Leaf) =>
	leaf.item.cardType === 'image' || leaf.body.kind === 'image';
export const buttonLeaf = (leaf: Leaf) => leaf.item.cardType === 'button';
export const string = (value: unknown) => (typeof value === 'string' ? value : '');
export const text = (leaf?: Leaf) => string(leaf?.item.cardData?.text);
export const href = (leaf: Leaf) => string(leaf.item.cardData?.href);

// The portable flow is a sequence of text tuples, each followed by any associated
// links. No references to node ids: duplicating a section can remap all of them.
export function groups<T>(items: T[], width: number, isButton: (item: T) => boolean) {
	const rows: T[][] = [];
	let fields = 0;
	for (const item of items) {
		const button = isButton(item);
		if (!rows.length || (!button && fields >= width)) {
			rows.push([]);
			fields = 0;
		}
		rows[rows.length - 1].push(item);
		if (!button) fields++;
	}
	return rows;
}
export function blank(width: number): PageNode[] {
	return Array.from({ length: width }, () => ({
		id: `story-${crypto.randomUUID()}`,
		kind: 'leaf',
		content: { $type: 'page.atmo.content#text', text: '' }
	}));
}
export const positions = [
	'Top left',
	'Top center',
	'Top right',
	'Middle left',
	'Center',
	'Middle right',
	'Bottom left',
	'Bottom center',
	'Bottom right'
];
export { appearance, phoneCrop } from '#lib/page/story-look.ts';
