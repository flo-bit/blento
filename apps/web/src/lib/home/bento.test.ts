import { expect, it } from 'vitest';
import { height, initial, place, tiles, width, type Layout } from './bento.ts';

it('swaps like-sized cards without disturbing the rest of the board', () => {
	expect(place(initial, 'map', 3, 0)).toEqual({ ...initial, map: 3, dog: 2 });
	expect(place(initial, 'live', 0, 2)).toEqual({ ...initial, live: 8, music: 6 });
	expect(place(initial, 'tram', 0, 0)).toBe(initial);
});

it('keeps every cell occupied exactly once as different sized cards move', () => {
	let layout: Layout = initial;
	for (const tile of tiles) {
		for (let target = 0; target < 12; target++) {
			layout = place(layout, tile, target % 4, Math.floor(target / 4));
			const cells = new Set<number>();
			for (const name of tiles) {
				const cell = layout[name];
				expect((cell % 4) + width(name)).toBeLessThanOrEqual(4);
				for (let x = 0; x < width(name); x++) {
					for (let y = 0; y < height(name); y++) cells.add(cell + x + 4 * y);
				}
			}
			expect(cells).toEqual(new Set(Array.from({ length: 12 }, (_, i) => i)));
		}
	}
});
