import { expect, it } from 'vitest';
import { storyLayout } from './story-grid.ts';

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
			{ gridMargin: 6, gridRadius: 14 }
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
	}
);
