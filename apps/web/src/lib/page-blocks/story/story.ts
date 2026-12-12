import type { PageNode } from '@atmo-dev/kit/page';
import type { Leaf } from '#lib/page/types.ts';
import type { BlockOptions } from '#lib/page/blocks.ts';
import { readFrame } from '#lib/page/image-frame.ts';

export const photoNode = (node: PageNode) =>
	node.presentation?.$type === 'page.atmo.presentation#image' ||
	node.content?.$type === 'page.atmo.content#image';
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
// Reject partial or out-of-range overrides as a whole: a bad option must
// not mask an otherwise valid shared crop. Ratio belongs to the layout.
export function phoneCrop(value: unknown) {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return;
	const frame = readFrame({ imageFrame: value });
	const { x, y, zoom } = value as Record<string, unknown>;
	if (x === frame.x && y === frame.y && zoom === frame.zoom) return frame;
}
export function appearance(options: BlockOptions, hero: boolean) {
	const choice = (v: unknown, values: string[]) => values.find((s) => s === v) ?? values[0];
	const integer = (v: unknown, max: number, fallback: number) =>
		typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : fallback;
	return {
		position: integer(options.position, 8, hero ? 4 : 3),
		phonePosition:
			hero && integer(options.phonePosition, 8, -1) >= 0
				? Number(options.phonePosition)
				: undefined,
		phoneFrame: phoneCrop(options.phoneFrame),
		tone: choice(
			options.tone,
			hero ? ['gradient', 'accent', 'clear'] : ['clear', 'accent', 'gradient']
		),
		height: choice(options.height, ['regular', 'compact', 'tall', 'viewport']),
		overlay: integer(options.overlay, 100, 55),
		ink: options.ink === 'dark' ? 'dark' : 'light',
		side: options.side === 'right' ? 'right' : 'left',
		order: options.order === 'text' ? 'text' : 'photo',
		photoWidth:
			typeof options.photoWidth === 'number' &&
			Number.isInteger(options.photoWidth) &&
			options.photoWidth >= 28 &&
			options.photoWidth <= 68
				? options.photoWidth
				: undefined,
		proportion: choice(options.proportion, ['half', 'small', 'large']),
		shape: choice(options.shape, ['square', 'landscape', 'portrait']),
		expanded: options.expanded === true,
		dots: options.dots === 'number' ? 'number' : 'dot'
	};
}
