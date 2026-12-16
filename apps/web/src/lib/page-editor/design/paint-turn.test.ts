import { describe, expect, it } from 'vitest';
import { cuts, flood, polygon, type Cut } from './paint-turn.ts';

const rest = [0, 21, 75].map((top) => ({ top, x: 0, y: 0 }));
const edges = Object.keys(cuts).flatMap((a) => Object.keys(cuts).map((b) => [a, b] as [Cut, Cut]));

describe('a color filling its card', () => {
	it.each(edges)('keeps its points and covers the card with cuts %s and %s', (a, b) => {
		for (const at of [0, 1, 2]) {
			const { part, whole } = flood(at, rest, [a, b], 380);
			expect(whole).toHaveLength(part.length);
			// The same points across: edges only move up or down.
			expect(whole.map(([x]) => x)).toEqual(part.map(([x]) => x));
			const down = whole.map(([, , y]) => y + rest[at].top);
			const top = at ? cuts[[a, b][at - 1] as Cut].split(', ').length : 2;
			expect(Math.max(...down.slice(0, top))).toBeLessThanOrEqual(0);
			expect(Math.min(...down.slice(top))).toBeGreaterThanOrEqual(380);
		}
	});
	it('starts from where the pointer had moved the parts', () => {
		const moved = [rest[0], { top: 21, x: -3, y: -3 }, { top: 75, x: 5, y: 6 }];
		const { part } = flood(1, moved, ['slope', 'slope'], 380);
		// Its own edge moves with it; the next one is 8px right of and 9px below that.
		expect(part).toEqual([
			[0, 0, 0],
			[100, 0, 12],
			[100, 8, 75],
			[0, 8, 63]
		]);
		expect(polygon(part.slice(2, 3))).toBe('polygon(calc(100% + 8px) 75px)');
	});
});
