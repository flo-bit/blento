import { expect, it } from 'vitest';
import { storyLayout } from './story-grid.ts';
import type { MiniMedia } from '#lib/page/miniature-media.ts';
import { shareTheme } from '#lib/og/theme.ts';

const palette = shareTheme({});

it.each([
	{ rows: 7, profile: 600, address: 64 },
	{ rows: 17, profile: 228, address: 64 },
	{ rows: 20, profile: 360, address: 128 }
])(
	'uses a full column between the profile and address for $rows phone rows',
	({ rows, profile, address }) => {
		const card = { kind: 'drawing', surface: 'base' } as const;
		const layout = storyLayout(
			{
				phone: true,
				columns: 8,
				rows,
				cells: [
					{ x: 0, y: 0, w: 8, h: rows - 3, card },
					{ x: 0, y: rows - 3, w: 5, h: 3, card },
					{ x: 5, y: rows - 3, w: 3, h: 3, card }
				]
			},
			profile,
			address,
			{ ...palette, gridMargin: 6, gridRadius: 14 }
		);
		const [top, left, right] = layout.cells;
		expect(top.w).toBe(936);
		expect(top.x).toBe(72);
		expect(left.x).toBe(top.x);
		expect(right.x + right.w).toBeCloseTo(top.x + top.w);
		expect(left.y).toBe(right.y);
		expect(left.y - top.y - top.h).toBeCloseTo(right.x - left.x - left.w);
		expect(top.y).toBeGreaterThan(layout.top + profile);
		expect(left.y + left.h).toBeLessThan(layout.address);
		expect(layout.address + address).toBeGreaterThan(1740);
		expect(1920 - layout.address - address).toBeCloseTo(layout.top);
		expect(top.phoneHeight).toBeGreaterThan(0);
		if (rows === 20) expect(top.phoneHeight).toBeGreaterThan(top.h);
	}
);

it.each(['Grid', 'carousel'] as const)(
	'frames %s in the same column without a second crop',
	(layout) => {
		const opening: MiniMedia = {
			kind: layout === 'Grid' ? 'gallery' : 'carousel',
			layout,
			columns: 2,
			gap: 8,
			size: 282,
			ratio: 0.8,
			phone: true,
			cards: ['a', 'b', 'c', 'd', 'e'].map((cid) => ({
				kind: 'photo',
				surface: 'transparent',
				image: { cid },
				label: '',
				frame: { x: 700, y: 380, zoom: 135, ratio: 'original' }
			}))
		};
		const { top, address, cells } = storyLayout(opening, 296, 128, {
			...palette,
			gridMargin: 8,
			gridRadius: 16
		});
		expect(cells[0].x).toBe(72);
		expect(cells[0].y).toBeCloseTo(top + 296 + 48);
		expect(Math.max(...cells.map((c) => c.x + c.w))).toBeCloseTo(1008);
		expect(Math.max(...cells.map((c) => c.y + c.h))).toBeCloseTo(address - 48);
		expect(top).toBeCloseTo(1920 - address - 128);
		for (const cell of cells) expect(cell.phoneHeight).toBe(cell.h);
	}
);

it('fits full-size row marks between the profile and a wrapped address', () => {
	const { top, address, cells } = storyLayout(
		{
			kind: 'links',
			phone: true,
			rows: Array.from({ length: 7 }, () => ({
				kind: 'link' as const,
				surface: 'base' as const,
				title: 'Notebook',
				detail: 'Weekly notes'
			}))
		},
		296,
		128,
		{ ...palette, gridMargin: 8, gridRadius: 16 }
	);
	expect(cells[0].y).toBeCloseTo(top + 296 + 48);
	expect(cells.length).toBeGreaterThanOrEqual(5);
	for (const cell of cells) {
		expect(cell).toMatchObject({ x: 72, w: 936, phoneHeight: cell.h });
		expect(cell.parts?.[0]).toMatchObject({ kind: 'rect', w: 936, h: cell.h });
		expect(cell.parts?.[2]).toMatchObject({ kind: 'line', body: true });
	}
	const last = cells.at(-1)!;
	expect(last.y + last.h).toBeCloseTo(address - 48);
	expect(top).toBeCloseTo(1920 - address - 128);
});
