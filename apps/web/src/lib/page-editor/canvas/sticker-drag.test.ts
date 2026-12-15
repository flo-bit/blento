import { expect, it } from 'vitest';
import { place, position } from '../../page/stickers.ts';
import { dropSticker, moveSticker, stickerUnder } from './sticker-drag.ts';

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

it('sticks to the card it is dropped on, but leaves sections and an explicit unpin alone', () => {
	const section = { id: 'intro', card: false, left: 0, top: 200, width: 1000, height: 600 };
	const targets = [card, section];
	const free = place({ x: 0, y: 0, size: 128, angle: 0 }, { x: 600, y: 900 }, page);
	const dropped = dropSticker(free, { x: 220, y: 340 }, page, targets);
	expect(dropped.anchor).toEqual({ id: card.id, x: 500, y: 500 });
	// The same spot on the card, wherever it reflows to in Preview or on a phone.
	expect(position(dropped, page, { ...card, left: 20, top: 90 })).toEqual({ x: 120, y: 110 });
	expect(dropSticker(free, { x: 600, y: 500 }, page, targets).anchor).toBeUndefined();
	const unpinned = place(dropped, { x: 220, y: 340 }, page);
	expect(dropSticker(unpinned, { x: 230, y: 345 }, page, targets, card.id).anchor).toBeUndefined();
	const next = { ...card, id: 'next', top: 700 };
	expect(dropSticker(dropped, { x: 220, y: 720 }, page, [...targets, next]).anchor?.id).toBe(
		'next'
	);
	expect(stickerUnder({ x: 220, y: 340 }, [section, card])?.id).toBe(card.id);
});
