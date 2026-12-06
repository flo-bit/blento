import { describe, expect, it } from 'vitest';
import { COLUMNS } from '#lib';
import { hasOverlaps } from '#lib/layout/algorithms.ts';
import { homeCards, shuffle } from './layout';

describe('homepage cards', () => {
	it('start without overlaps, inside the grid, in both layouts', () => {
		const cards = homeCards();
		expect(hasOverlaps(cards, false)).toBe(false);
		expect(hasOverlaps(cards, true)).toBe(false);
		for (const card of cards) {
			expect(card.x + card.w).toBeLessThanOrEqual(COLUMNS);
			expect(card.mobileX + card.mobileW).toBeLessThanOrEqual(COLUMNS);
		}
	});
	it('shuffle into another valid arrangement, leaving the other layout alone', () => {
		for (const mobile of [false, true]) {
			const cards = homeCards();
			const before = JSON.stringify(cards);
			shuffle(cards, mobile);
			expect(hasOverlaps(cards, mobile)).toBe(false);
			expect(JSON.stringify(cards)).not.toBe(before);
			const other = homeCards();
			for (const [i, card] of cards.entries()) {
				if (mobile) expect([card.x, card.y]).toEqual([other[i].x, other[i].y]);
				else expect([card.mobileX, card.mobileY]).toEqual([other[i].mobileX, other[i].mobileY]);
			}
		}
	});
});
