/** How a Hero or Split reads its options. Shared by the block and its static miniature. */
import type { BlockOptions } from './blocks.ts';
import { readFrame } from './image-frame.ts';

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
