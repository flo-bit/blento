import { expect, it } from 'vitest';
import { place, position } from '../../page/stickers.ts';
import { moveSticker } from './sticker-drag.ts';

const page = { left: 0, top: 0, width: 1000, height: 1400 };
const card = { id: 'note', card: true, left: 120, top: 320, width: 200, height: 40 };
const pinned = place({ x: 0, y: 0, size: 128, angle: -15 }, { x: 220, y: 340 }, page, card);

it('keeps an overlapping edge pinned but releases a sticker dragged off its subject', () => {
	const edge = moveSticker(pinned, { x: 332, y: 343 }, page, card);
	expect(edge.anchor?.id).toBe(card.id);
	expect(position(edge, page, { ...card, top: 500 })).toEqual({ x: 332, y: 523 });
	const away = { x: 455, y: 925 };
	const free = moveSticker(edge, away, page, card);
	expect(free.anchor).toBeUndefined();
	expect(position(free, page, card)).toEqual(away);
});

it('never snaps back to the record offset limit on tiny targets or missing layouts', () => {
	const point = { x: 200, y: 366 };
	for (const target of [undefined, { ...card, height: 10 }]) {
		const free = moveSticker(pinned, point, page, target);
		expect(free.anchor).toBeUndefined();
		expect(position(free, page, target)).toEqual(point);
	}
});
