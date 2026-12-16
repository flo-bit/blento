import { describe, expect, it } from 'vitest';
import type { Leaf } from './types.ts';
import {
	CELL,
	COLS,
	coreOf,
	createBoard,
	home,
	isBoard,
	MAX_ZOOM,
	minZoom,
	mountedArea,
	OPENING_ROWS,
	pan,
	ROWS,
	viewOf,
	withBoard,
	zoomAt,
	type Camera,
	type Placed
} from './board.ts';

type Card = Pick<Leaf, 'id' | 'item' | 'body'>;
const withData = (made: Card, cardData: Record<string, unknown>): Card => ({
	...made,
	item: { ...made.item, cardData }
});
function card(id: string, x: number, y: number, w: number, h: number, cardType = 'text'): Card {
	const item = { id, x, y, w, h, mobileX: 0, mobileY: 0, mobileW: 8, mobileH: 4 };
	return { id, item: { ...item, cardType, cardData: {} }, body: { kind: 'card' } };
}
const SIZES = [
	[2, 2],
	[4, 3],
	[3, 2],
	[2, 3],
	[3, 3],
	[4, 2]
];
/** Cards below one another: the first three lie in the opening. */
function deckOf(count: number) {
	let y = 0;
	return Array.from({ length: count }, (_, i) => {
		const [w, h] = SIZES[i % SIZES.length];
		const made = card(`c${i}`, i % 4, y, w, h);
		y += h;
		return made;
	});
}
const [W, H] = [COLS * CELL, ROWS * CELL];
const around = { left: -3 * W, right: 4 * W, top: -3 * H, bottom: 4 * H };

/** The room a turned card takes. */
function bounds({ x, y, width, height, angle }: Placed<Card>) {
	const turn = Math.abs((angle * Math.PI) / 180);
	const w = width * Math.cos(turn) + height * Math.sin(turn);
	const h = height * Math.cos(turn) + width * Math.sin(turn);
	const [cx, cy] = [x + width / 2, y + height / 2];
	return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 };
}
function overlaps(placed: Placed<Card>[]) {
	const boxes = placed.map((card) => ({ id: card.id, ...bounds(card) }));
	return boxes.flatMap((a, i) =>
		boxes
			.slice(i + 1)
			.filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
			.map((b) => `${a.id} ${b.id}`)
	);
}

describe('the mark on a grid', () => {
	const grid = {
		id: 'grid',
		kind: 'container' as const,
		preset: 'grid',
		layout: { $type: 'page.atmo.layout#grid' } as never,
		children: []
	};
	it('is put on and taken off without a trace', () => {
		expect(isBoard(grid)).toBe(false);
		const on = withBoard(grid, true);
		expect(isBoard(on)).toBe(true);
		expect(withBoard(on, false)).toEqual(grid);
		const styled = { ...grid, style: { section: { width: 'wide' } } as never };
		expect(withBoard(withBoard(styled, true), false)).toEqual(styled);
	});
	it('means nothing on other layouts, or in a version this build does not know', () => {
		const on = withBoard(grid, true);
		expect(isBoard({ ...on, layout: { $type: 'page.atmo.layout#flow' } })).toBe(false);
		for (const board of [true, {}, { version: 2 }, { version: '1' }, null])
			expect(isBoard({ ...grid, style: { board } })).toBe(false);
	});
});

describe('the endless board', () => {
	it.each([1, 3, 12, 48])('never lets cards touch or share an id, with %i', (count) => {
		const placed = createBoard(deckOf(count))(around);
		expect(overlaps(placed)).toEqual([]);
		expect(new Set(placed.map(({ id }) => id)).size).toBe(placed.length);
	});

	it('is the same on every visit, also far out, and well filled', () => {
		for (const count of [3, 48])
			for (const [tx, ty] of [
				[5, -8],
				[90000, -70000]
			]) {
				const area = { left: tx * W, right: (tx + 2) * W, top: ty * H, bottom: (ty + 2) * H };
				const placed = createBoard(deckOf(count))(area);
				expect(placed).toEqual(createBoard(deckOf(count))(area));
				const filled = placed.reduce((sum, { card }) => sum + card.item.w * card.item.h, 0);
				expect(filled / (4 * COLS * ROWS)).toBeGreaterThan(0.45);
			}
	});

	it('opens with the first rows as arranged, under their own ids', () => {
		const deck = deckOf(48);
		const placed = createBoard(deck)(around);
		const first = deck.filter(({ item }) => item.y < OPENING_ROWS);
		const shown = first.map(({ id }) => placed.find((card) => card.id === id)!);
		for (const [i, { item }] of first.entries()) {
			expect(Math.round((shown[i].x - shown[0].x) / CELL)).toBe(item.x - first[0].item.x);
			expect(Math.round((shown[i].y - shown[0].y) / CELL)).toBe(item.y - first[0].item.y);
		}
		for (const { id, item } of deck)
			if (item.y >= OPENING_ROWS) expect(placed.some((card) => card.id === id)).toBe(false);
	});

	/** A homepage: words, a button, photos and drawings, some below the opening. */
	function mixed() {
		const draws = Array.from({ length: 6 }, (_, i) => card(`d${i}`, 0, 20 + i * 3, 2, 2, 'draw'));
		const photos = Array.from({ length: 5 }, (_, i) => card(`p${i}`, 4, 20 + i * 3, 4, 3, 'image'));
		const linked = withData(card('linked', 0, 60, 3, 3, 'image'), { href: 'https://atmo.page' });
		const captioned = withData(card('captioned', 4, 60, 3, 3, 'image'), { label: 'Me' });
		const words = ['text', 'button', 'link', 'clock', 'countdown', 'bigsocial'].map((type, i) =>
			card(`w${i}`, 0, i * 4, 4, 2, type)
		);
		return {
			photos,
			once: [...words, linked, captioned],
			all: [...words, ...draws, ...photos, linked, captioned]
		};
	}

	it('repeats drawings and photos only: every word, link and action is there once', () => {
		const { once, all } = mixed();
		const placed = createBoard(all)({ left: -5 * W, right: 6 * W, top: -5 * H, bottom: 6 * H });
		for (const { id } of once)
			expect(
				placed.filter((p) => p.card.id === id).map((p) => p.id),
				id
			).toEqual([id]);
		for (const { id } of all)
			expect(
				placed.some((p) => p.card.id === id),
				id
			).toBe(true);
		expect(overlaps(placed)).toEqual([]);
	});

	it('never has a photo and its copy in one view, even zoomed out', () => {
		const { photos, all } = mixed();
		const placed = createBoard(all)(around);
		for (const size of [
			{ width: 320, height: 568 },
			{ width: 390, height: 844 },
			{ width: 1440, height: 900 }
		]) {
			const [w, h] = [size.width / minZoom(size), size.height / minZoom(size)];
			for (const { id } of photos) {
				const copies = placed.filter((p) => p.card.id === id);
				for (const [i, a] of copies.entries())
					for (const b of copies.slice(i + 1)) {
						const gap = [Math.abs(a.x - b.x) - a.width, Math.abs(a.y - b.y) - a.height];
						expect(gap[0] > w || gap[1] > h, `${a.id} ${b.id}`).toBe(true);
					}
			}
		}
	});

	it('leaves no large hole anywhere, also where the words are in the first block', () => {
		const placed = createBoard(mixed().all)(around);
		const size = 5 * CELL;
		for (let x = -2 * W; x < 3 * W; x += CELL)
			for (let y = -2 * H; y < 3 * H; y += CELL) {
				const seen = placed.some(
					(p) => p.x < x + size && p.x + p.width > x && p.y < y + size && p.y + p.height > y
				);
				expect(seen, `${x} ${y}`).toBe(true);
			}
	});

	it('holds a large collection: each photo somewhere, each text once', () => {
		const photos = Array.from({ length: 30 }, (_, i) => card(`p${i}`, 0, i * 4, 8, 4, 'image'));
		const texts = deckOf(40).map((c) => ({ ...c, item: { ...c.item, y: c.item.y + 300 } }));
		const draws = [0, 1, 2].map((i) => card(`d${i}`, 0, 600 + i, 1, 1, 'draw'));
		const placed = createBoard([...photos, ...texts, ...draws])({
			left: -6 * W,
			right: 7 * W,
			top: -6 * H,
			bottom: 7 * H
		});
		for (const { id } of photos)
			expect(
				placed.some((p) => p.card.id === id),
				id
			).toBe(true);
		for (const { id } of texts) expect(placed.filter((p) => p.card.id === id)).toHaveLength(1);
	});

	it('shows heavy cards once, wherever they lie, and nothing over them', () => {
		const feeds = [
			card('feed', 0, 2, 8, 8, 'blueskyFeed'),
			card('map', 0, 30, 8, 6, 'mapLocation')
		];
		const deck = [
			...feeds,
			...deckOf(12).map((c) => ({ ...c, item: { ...c.item, y: c.item.y + 40 } }))
		];
		const placed = createBoard(deck)(around);
		for (const { id } of feeds) expect(placed.filter(({ card }) => card.id === id)).toHaveLength(1);
		expect(overlaps(placed)).toEqual([]);
		expect(createBoard(feeds)(around)).toHaveLength(2);
		expect(createBoard([])(around)).toEqual([]);
	});

	it('mounts a bounded number of cards at any size, zoom and place', () => {
		const tiny = Array.from({ length: 60 }, (_, i) =>
			card(`t${i}`, i % 8, Math.floor(i / 8), 1, 1)
		);
		for (const deck of [deckOf(48), tiny]) {
			const cardsIn = createBoard(deck);
			for (const size of [
				{ width: 320, height: 568 },
				{ width: 3840, height: 2160 }
			])
				for (const x of [0, -4e6]) {
					const camera = { x, y: -x / 3, zoom: minZoom(size) };
					expect(cardsIn(mountedArea(camera, size)).length).toBeLessThan(400);
				}
		}
	});

	it('finds every card in view, also those reaching in from another tile', () => {
		const all = createBoard(deckOf(48))(around);
		const size = { width: 900, height: 700 };
		for (const [x, y] of [
			[0, 0],
			[W, H],
			[-1300, 900]
		]) {
			const view = viewOf({ x, y, zoom: 1 }, size);
			const ids = new Set(
				createBoard(deckOf(48))(mountedArea({ x, y, zoom: 1 }, size)).map(({ id }) => id)
			);
			for (const placed of all) {
				const box = bounds(placed);
				const seen =
					box.left < view.right &&
					box.right > view.left &&
					box.top < view.bottom &&
					box.bottom > view.top;
				if (seen) expect(ids.has(placed.id), placed.id).toBe(true);
			}
		}
	});
});

describe('the camera', () => {
	const size = { width: 1000, height: 800 };
	const camera: Camera = { x: 300, y: -200, zoom: 0.8 };

	it('keeps the point under the pointer while zooming', () => {
		const at = { x: 240, y: -130 };
		const next = zoomAt(camera, 1.7, size, at);
		expect(next.x + at.x / next.zoom).toBeCloseTo(camera.x + at.x / camera.zoom);
		expect(next.y + at.y / next.zoom).toBeCloseTo(camera.y + at.y / camera.zoom);
	});

	it('stays put at the zoom limits', () => {
		const near = { ...camera, zoom: MAX_ZOOM };
		expect(zoomAt(near, 3, size, { x: 400, y: 300 })).toEqual(near);
		const far = { ...camera, zoom: minZoom(size) };
		expect(zoomAt(far, 0.1, size, { x: 400, y: 300 })).toEqual(far);
	});

	it('moves with the hand at any zoom', () => {
		expect(pan(camera, 80, -40)).toEqual({ x: 200, y: -150, zoom: 0.8 });
	});

	// Name, text and button, as the homepage opens, between pictures.
	const opening = [
		card('side', 0, 0, 2, 3, 'image'),
		card('mark', 2, 0, 2, 1, 'draw'),
		card('name', 2, 1, 4, 2),
		card('about', 2, 3, 4, 2),
		card('enter', 2, 5, 4, 1, 'button'),
		card('below', 2, 6, 4, 2, 'image'),
		card('note', 6, 3, 2, 2)
	];
	it.each([
		[320, 568],
		[375, 667],
		[390, 844],
		[844, 390],
		[1440, 900]
	])('starts with every word clear of the controls at %ix%i', (width, height) => {
		const size = { width, height };
		const camera = home(size, coreOf(opening));
		const placed = createBoard(opening)(mountedArea(camera, size));
		const low = height < 500;
		for (const id of ['name', 'about', 'enter']) {
			const box = bounds(placed.find((p) => p.id === id)!);
			const x = (at: number) => (at - camera.x) * camera.zoom + width / 2;
			const y = (at: number) => (at - camera.y) * camera.zoom + height / 2;
			expect(y(box.top), id).toBeGreaterThan(low ? 4 : 56);
			expect(y(box.bottom), id).toBeLessThan(height - (low ? 68 : 78));
			expect(x(box.left), id).toBeGreaterThan(low ? 160 : 12);
			expect(x(box.right), id).toBeLessThan(width - (low ? 160 : 12));
		}
		// The pictures beside them reach into view.
		const view = viewOf(camera, size);
		const side = bounds(placed.find((p) => p.id === 'side')!);
		expect((side.right - view.left) * camera.zoom).toBeGreaterThan(6);
	});

	it('keeps a long opening readable: it starts at the top', () => {
		const long = [card('a', 2, 0, 4, 4), card('b', 2, 4, 4, 4)];
		const size = { width: 700, height: 320 };
		const camera = home(size, coreOf(long));
		expect(camera.zoom).toBe(0.5);
		expect((coreOf(long).top - viewOf(camera, size).top) * camera.zoom).toBeCloseTo(12);
		for (const cards of [[], [card('map', 0, 0, 8, 6, 'mapLocation')]])
			expect(Object.values(home(size, coreOf(cards))).every(Number.isFinite)).toBe(true);
	});
});
