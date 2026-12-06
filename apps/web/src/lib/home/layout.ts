import { COLUMNS } from '#lib';
import type { Item } from '#lib/types.ts';

type Box = [x: number, y: number, w: number, h: number];

const card = (id: string, desktop: Box, mobile: Box, color?: string): Item => ({
	id,
	cardType: id,
	color,
	// The drawing card's canvas: a square, whatever size the card is shown at.
	cardData: id === 'draw' ? { viewBox: '0 0 200 200' } : {},
	x: desktop[0],
	y: desktop[1],
	w: desktop[2],
	h: desktop[3],
	mobileX: mobile[0],
	mobileY: mobile[1],
	mobileW: mobile[2],
	mobileH: mobile[3]
});

/** The homepage's cards: the same 8-column grid, with a wide and a narrow layout, as any page. */
export const homeCards = (): Item[] => [
	card('hello', [0, 0, 4, 2], [0, 0, 8, 4], 'accent'),
	card('post', [4, 0, 4, 4], [0, 4, 8, 7]),
	card('yours', [0, 2, 4, 2], [0, 11, 8, 4]),
	card('dino', [0, 4, 4, 2], [0, 15, 8, 4]),
	card('draw', [4, 4, 2, 2], [0, 19, 4, 4]),
	card('free', [6, 4, 2, 2], [4, 19, 4, 4], 'accent'),
	card('sites', [0, 6, 8, 3], [0, 23, 8, 5]),
	card('open', [0, 9, 4, 2], [0, 28, 8, 4]),
	card('layouts', [4, 9, 2, 2], [0, 32, 4, 4]),
	card('domain', [6, 9, 2, 2], [4, 32, 4, 4]),
	card('colors', [0, 11, 4, 3], [0, 36, 8, 6]),
	card('kinds', [4, 11, 4, 3], [0, 42, 8, 6]),
	card('start', [0, 14, 8, 1], [0, 48, 8, 2], 'transparent')
];

/** A new arrangement: the cards in random order, each in the first free spot. */
export function shuffle(items: Item[], mobile: boolean, random = Math.random) {
	const order = [...items];
	for (let i = order.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[order[i], order[j]] = [order[j], order[i]];
	}
	const taken: boolean[][] = [];
	const free = (x: number, y: number, w: number, h: number) => {
		for (let row = y; row < y + h; row++)
			for (let col = x; col < x + w; col++) if (taken[row]?.[col]) return false;
		return true;
	};
	for (const item of order) {
		const w = mobile ? item.mobileW : item.w;
		const h = mobile ? item.mobileH : item.h;
		const step = mobile ? 2 : 1;
		place: for (let y = 0; ; y += step) {
			for (let x = 0; x + w <= COLUMNS; x += 2) {
				if (!free(x, y, w, h)) continue;
				for (let row = y; row < y + h; row++)
					for (let col = x; col < x + w; col++) (taken[row] ??= [])[col] = true;
				if (mobile) [item.mobileX, item.mobileY] = [x, y];
				else [item.x, item.y] = [x, y];
				break place;
			}
		}
	}
}
