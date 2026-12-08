/**
 * Whether the two arrangements of a grid still follow each other. The legacy editor kept this
 * as a flag in the page's preferences (`editedOn`); `page.atmo` has no such field, so it is read
 * from the layout itself: if one arrangement is exactly what mirroring the other gives, they are
 * in sync and stay so until the derived one is edited by hand.
 */
import { mirrorLayout } from '#lib/layout/index.ts';
import type { Item } from '#lib/types.ts';

const CELLS = ['x', 'y', 'w', 'h', 'mobileX', 'mobileY', 'mobileW', 'mobileH'] as const;
const cells = (items: Item[]) => JSON.stringify(items.map((item) => CELLS.map((key) => item[key])));

/** The legacy `editedOn` bits: 1 the wide arrangement leads, 2 the narrow one, 3 independent. */
export function editedOnOf(items: Item[]): number {
	if (items.length === 0) return 0;
	for (const [fromMobile, bits] of [
		[false, 1],
		[true, 2]
	] as const) {
		// Plain copies: a card may be a live view over its node (`NodeCard`).
		const copy = items.map((item) => JSON.parse(JSON.stringify(item)) as Item);
		mirrorLayout(copy, fromMobile);
		if (cells(copy) === cells(items)) return bits;
	}
	return 3;
}
