/** Shared by the responsive media block and its static miniatures. */
import type { BlockOptions } from './blocks.ts';

export const layouts = ['Grid', 'Masonry', 'Justified', 'Filmstrip', 'Slideshow'] as const;
export const sizes = ['Small', 'Medium', 'Large'] as const;
export const shapes = ['Square', 'Portrait', 'Landscape'] as const;
export const speeds = ['Slow', 'Steady', 'Fast'] as const;
function choice<T extends string>(value: unknown, values: readonly T[], fallback: T): T {
	return values.find((v) => v === value) ?? fallback;
}
export function preferences(options: BlockOptions) {
	const columns = options.columns;
	const bounded = (n: unknown, min: number, max: number) =>
		typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : undefined;
	return {
		frameHeight: bounded(options.frameHeight, 65, 150),
		gapPx: bounded(options.gapPx, 0, 40),
		stripHeight: bounded(options.stripHeight, 100, 440),
		layout: choice(options.layout, layouts, 'Grid'),
		size: choice(options.size, sizes, 'Medium'),
		shape: choice(options.shape, shapes, 'Square'),
		speed: choice(options.speed, speeds, 'Steady'),
		gap: choice(options.gap, ['None', 'Small', 'Medium', 'Large'] as const, 'Small'),
		columns:
			typeof columns === 'number' && Number.isInteger(columns) && columns >= 1 && columns <= 6
				? columns
				: 3,
		arrows: options.arrows !== false,
		dots: options.dots !== false,
		right: options.right === true,
		captions: options.captions !== false,
		rounded: options.rounded !== false,
		zoom: options.zoom !== false
	};
}
export type Preferences = ReturnType<typeof preferences>;

// Choose row breaks together, not greedily: a portrait left on its own at
// the end can otherwise become several times taller than its neighbors.
// A bounded look-ahead keeps this linear, even for long albums.
export function justified(aspects: number[], width: number, columns: number, gap: number) {
	if (!width) return [];
	const target = (width - gap * (columns - 1)) / columns;
	const costs: number[] = [];
	const breaks: number[] = [];
	costs[aspects.length] = 0;
	for (let i = aspects.length - 1; i >= 0; i--) {
		let sum = 0;
		costs[i] = Infinity;
		for (let j = i; j < Math.min(aspects.length, i + columns * 2); j++) {
			sum += aspects[j];
			const height = (width - gap * (j - i)) / sum;
			if (height <= 0) break;
			const cost = costs[j + 1] + Math.log(height / target) ** 2;
			if (cost < costs[i]) {
				costs[i] = cost;
				breaks[i] = j + 1;
			}
		}
	}
	const widths: number[] = [];
	for (let i = 0; i < aspects.length; i = breaks[i]) {
		const row = aspects.slice(i, breaks[i]);
		const height = (width - gap * (row.length - 1)) / row.reduce((sum, n) => sum + n, 0);
		for (const a of row) widths.push(height * a);
	}
	return widths;
}
