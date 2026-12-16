/**
 * The endless board: an ordinary Cards grid, marked with `style.board`, shown as a plane to pan
 * and zoom. Its first rows open the board as arranged, and every other card with words or a link
 * lies once nearby. Only decoration goes on forever: drawings all over, photos far from their own
 * copies. Where they lie follows from the stored cells alone, so no copy is ever saved.
 * Readers that do not know the mark show the grid.
 */
import type { PageNode } from '@atmo-dev/kit/page';
import type { Leaf } from './types.ts';

const VERSION = 1;
export function isBoard(node: { id?: unknown; style?: unknown; layout?: unknown }): boolean {
	const mark = (node.style as { board?: { version?: unknown } } | undefined)?.board;
	const layout = node.layout as { $type?: unknown } | undefined;
	return mark?.version === VERSION && layout?.$type === 'page.atmo.layout#grid';
}
/** The same grid, with or without the mark. Cells, cards and every other field stay. */
export function withBoard(node: PageNode, on: boolean): PageNode {
	const style: NonNullable<PageNode['style']> & { board?: unknown } = { ...node.style };
	if (on) style.board = { version: VERSION };
	else delete style.board;
	const next = { ...node, style };
	if (!Object.keys(style).length) delete (next as PageNode).style;
	return next;
}

/** Rows of the grid, as arranged for wide screens, that open the board. */
export const OPENING_ROWS = 8;
/** Cards cheap enough to turn and move. Any other (feeds, maps, players) stays in its own cells. */
const LIGHT = new Set([
	'text',
	'section',
	'image',
	'link',
	'button',
	'bigsocial',
	'clock',
	'countdown',
	'draw',
	'vcard'
]);
export const isLight = ({ item, body }: Pick<Leaf, 'item' | 'body'>) =>
	body.kind === 'social' || LIGHT.has(item.cardType);
/** A drawing or a photo that says nothing and leads nowhere: the only cards shown more than once. */
export const repeats = ({ item }: Pick<Leaf, 'item'>) =>
	(item.cardType === 'draw' || item.cardType === 'image') &&
	!item.cardData.href &&
	!item.cardData.label;

export const CELL = 96;
export const COLS = 16;
export const ROWS = 12;
/** Space between two cells' cards; half of it is each card's own room to shift and turn. */
export const GAP = 28;
const SHIFT = 5;
const TURN = 8;

/** Grid columns; one is one cell of the board. */
const GRID = 8;
type Cells = { x: number; y: number; w: number; h: number };
/** What the board needs of a leaf. */
export type BoardCard = Pick<Leaf, 'id' | 'item' | 'body'>;
/** A card on the board, in world pixels. */
export type Placed<T extends BoardCard = BoardCard> = {
	id: string;
	card: T;
	x: number;
	y: number;
	width: number;
	height: number;
	angle: number;
};
export type Camera = { x: number; y: number; zoom: number };
export type Size = { width: number; height: number };
export type Rect = { left: number; top: number; right: number; bottom: number };
type Point = { x: number; y: number };

// --- Camera: `x`, `y` is the world point in the middle of the view. ------------------------------

export const MAX_ZOOM = 2;
/** Far enough out for an overview, but never so far that a photo meets its own copy. */
export const minZoom = ({ width, height }: Size) =>
	Math.min(1, Math.max(0.45, Math.sqrt((width * height) / 4.4e6)));
export const clampZoom = (zoom: number, size: Size) =>
	Math.min(MAX_ZOOM, Math.max(minZoom(size), zoom));

/**
 * What the start keeps clear, in screen pixels: the board's controls above and the page's own below.
 * A low screen has both beside the cards or close to its edge. `Board.svelte` has the same in CSS.
 */
export const LOW = 500;
const clear = (height: number) =>
	height < LOW ? { top: 12, bottom: 76 } : { top: 64, bottom: 88 };
/** Of the cards beside the middle ones, this much shows on each side of a phone. */
export const PEEK = 14;
/** Smaller, the words would be hard to read: a taller opening starts at its top instead. */
export const START_ZOOM = 0.5;

/** The start: the opening's words, whole and as large as they fit, with their neighbours' edges. */
export function home({ width, height }: Size, core: Rect): Camera {
	const { top, bottom } = clear(height);
	const [w, h] = [core.right - core.left, core.bottom - core.top];
	const fit = Math.min((width - PEEK * 2) / (w + GAP * 2), (height - top - bottom) / h);
	const zoom = Math.min(1, Math.max(START_ZOOM, fit));
	const middle = (core.top + core.bottom) / 2 + (bottom - top) / 2 / zoom;
	return {
		x: (core.left + core.right) / 2,
		y: Math.min(middle, core.top + (height / 2 - top) / zoom),
		zoom
	};
}

export const pan = (camera: Camera, dx: number, dy: number): Camera => ({
	...camera,
	x: camera.x - dx / camera.zoom,
	y: camera.y - dy / camera.zoom
});

/** Zooms around `at`, a screen offset from the middle of the view, which stays where it is. */
export function zoomAt(camera: Camera, factor: number, size: Size, at: Point = { x: 0, y: 0 }) {
	const zoom = clampZoom(camera.zoom * factor, size);
	const shift = 1 / camera.zoom - 1 / zoom;
	return { x: camera.x + at.x * shift, y: camera.y + at.y * shift, zoom };
}

export function viewOf({ x, y, zoom }: Camera, { width, height }: Size): Rect {
	const [w, h] = [width / zoom / 2, height / zoom / 2];
	return { left: x - w, top: y - h, right: x + w, bottom: y + h };
}

/** The view with a margin, in steps of two cells: it changes now and then, not every frame. */
export function mountedArea(camera: Camera, size: Size): Rect {
	const step = CELL * 2;
	const { left, top, right, bottom } = viewOf(camera, size);
	return {
		left: (Math.floor(left / step) - 1) * step,
		top: (Math.floor(top / step) - 1) * step,
		right: (Math.ceil(right / step) + 1) * step,
		bottom: (Math.ceil(bottom / step) + 1) * step
	};
}

export const touches = ({ x, y, width, height }: Omit<Placed, 'card' | 'id'>, area: Rect) =>
	x < area.right && x + width > area.left && y < area.bottom && y + height > area.top;

export const mod = (value: number, by: number) => ((value % by) + by) % by;

// --- Cards ---------------------------------------------------------------------------------------

/** Numbers in [0, 1) that depend only on the seed. */
function random(...seed: number[]) {
	let state = 0x9e3779b9;
	for (const part of seed) {
		state = Math.imul(state ^ part, 0x85ebca6b);
		state ^= state >>> 13;
	}
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}
type Random = () => number;
const pick = <T>(from: readonly T[], next: Random): T | undefined =>
	from[Math.floor(next() * from.length)];
const sizeOf = ({ item }: BoardCard) => ({ w: item.w, h: item.h });
const hits = (a: Cells, b: Cells) =>
	a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** A card in its cells, shifted and turned a little: never past its own half of the gap. */
function lay<T extends BoardCard>(id: string, card: T, cells: Cells, next: Random, turn = TURN) {
	const [width, height] = [cells.w * CELL - GAP, cells.h * CELL - GAP];
	const shift = () => (next() * 2 - 1) * SHIFT;
	const most = ((turn * 2) / Math.max(width, height)) * (180 / Math.PI);
	return {
		id,
		card,
		x: cells.x * CELL + GAP / 2 + shift(),
		y: cells.y * CELL + GAP / 2 + shift(),
		width,
		height,
		angle: (next() * 2 - 1) * most
	} satisfies Placed<T>;
}

/** The grid's own cells, around the middle of the first tile. Heavy cards from any row included. */
function openingOf<T extends BoardCard>(cards: readonly T[]) {
	const shown = cards.filter((card) => card.item.y < OPENING_ROWS || !isLight(card));
	const rows = Math.max(0, ...cards.map(({ item }) => Math.min(OPENING_ROWS, item.y + item.h)));
	return shown.map((card) => ({
		card,
		x: (COLS - GRID) / 2 + card.item.x,
		y: ROWS / 2 - Math.ceil(rows / 2) + card.item.y,
		...sizeOf(card)
	}));
}

/**
 * Where the board starts: around the words, links and buttons in the middle four columns, else
 * around those columns as they are.
 */
export function coreOf(cards: readonly BoardCard[]): Rect {
	const [from, to] = [(COLS - GRID) / 2 + 2, (COLS + GRID) / 2 - 2];
	const opening = openingOf(cards).filter(({ card }) => card.item.y < OPENING_ROWS);
	const middle = opening.filter(({ x, w }) => x < to && x + w > from);
	const words = middle.filter(
		({ card, x, w }) => x >= from && x + w <= to && isLight(card) && !repeats(card)
	);
	const within = words.length ? words : middle.length ? middle : opening;
	const top = within.length ? Math.min(...within.map(({ y }) => y)) : 0;
	const bottom = within.length
		? Math.min(top + OPENING_ROWS, Math.max(...within.map(({ y, h }) => y + h)))
		: ROWS;
	return {
		left: from * CELL + GAP / 2,
		right: to * CELL - GAP / 2,
		top: top * CELL + GAP / 2,
		bottom: bottom * CELL - GAP / 2
	};
}

/** Fewer drawings than this are too few to fill a board alone: the photos help. */
const FEW = 3;
/** Which cards fill the board, which photos return at a distance, and which lie there once. */
function sortOut<T extends BoardCard>(cards: readonly T[]) {
	const light = cards.filter((card) => isLight(card) && card.item.w <= COLS && card.item.h <= ROWS);
	const decor = light.filter(repeats);
	const draws = decor.filter(({ item }) => item.cardType === 'draw');
	// Nothing but words: they are all there is to fill it with.
	const marks = draws.length >= FEW ? draws : decor.length ? decor : light;
	return { marks, photos: decor.filter((card) => !marks.includes(card)) };
}

type Slot<T> = Cells & { card: T };
const areaOf = (cells: readonly { w: number; h: number }[]) =>
	cells.reduce((sum, { w, h }) => sum + w * h, 0);
const centerOf = ({ x, y, w, h }: Cells) => ({ x: x + w / 2, y: y + h / 2 });

/** A rectangle of cells that repeats in both directions: past its right edge comes its left. */
function createBlock(width: number, height: number) {
	const taken = new Uint8Array(width * height);
	const [left, top] = [(COLS - width) / 2, (ROWS - height) / 2];
	const mark = ({ x, y, w, h }: Cells, value: 0 | 1) => {
		for (let row = y; row < y + h; row++)
			for (let col = x; col < x + w; col++)
				taken[mod(row, height) * width + mod(col, width)] = value;
	};
	const isFree = ({ x, y, w, h }: Cells) => {
		for (let row = y; row < y + h; row++)
			for (let col = x; col < x + w; col++)
				if (taken[mod(row, height) * width + mod(col, width)]) return false;
		return true;
	};
	return {
		width,
		height,
		take: (slot: Cells) => mark(slot, 1),
		free: (slot: Cells) => mark(slot, 0),
		filled: () => taken.reduce((sum, cell) => sum + cell, 0) / taken.length,
		/** Every free place for a card, around the middle of the opening. */
		places({ w, h }: { w: number; h: number }) {
			const out: Cells[] = [];
			for (let y = top; y < top + height; y++)
				for (let x = left; x < left + width; x++) {
					const place = { x, y, w, h };
					if (isFree(place)) out.push(place);
				}
			return out;
		},
		/** Some of them, from anywhere. */
		sample({ w, h }: { w: number; h: number }, next: Random) {
			const out: Cells[] = [];
			for (let i = 0; i < TRIES * 8 && out.length < TRIES; i++) {
				const [x, y] = [left + Math.floor(next() * width), top + Math.floor(next() * height)];
				const place = { x, y, w, h };
				if (isFree(place)) out.push(place);
			}
			return out;
		},
		/** From a place to the nearest of some others, the short way round. */
		distance(place: Cells, others: readonly Cells[]) {
			// In half cells and squared: this runs for every place tried, so whole numbers only.
			const [atX, atY] = [place.x * 2 + place.w, place.y * 2 + place.h];
			const [roundX, roundY] = [width * 2, height * 2];
			let least = Infinity;
			for (const { x, y, w, h } of others) {
				const across = Math.abs(atX - x * 2 - w) % roundX;
				const down = Math.abs(atY - y * 2 - h) % roundY;
				const dx = Math.min(across, roundX - across);
				const dy = Math.min(down, roundY - down);
				least = Math.min(least, dx * dx + dy * dy);
			}
			return Math.sqrt(least) / 2;
		}
	};
}
const best = (places: readonly Cells[], rate: (place: Cells) => number) => {
	const rated = places.map(rate);
	return places[rated.indexOf(Math.max(...rated))] as Cells | undefined;
};

/** How full the board is, in cells, and how many cards that may take for each tile's worth. */
const FULL = 0.56;
const MOST = 26;
/** Copies of a drawing this far apart are far enough; then even gaps matter more. */
const APART = 16;
/** Places tried for each drawing. */
const TRIES = 72;

/**
 * A board from a grid's cards: what lies in an area. Cards with words lie there once. Everything
 * else is in a block that repeats, wider than the furthest view: a photo and its copy are never
 * seen together, and copies of a drawing keep their distance.
 */
export function createBoard<T extends BoardCard>(cards: readonly T[]) {
	const { marks, photos } = sortOut(cards);
	const first = openingOf(cards);
	const opens = new Set(first.map(({ card }) => card));
	const once = cards.filter(
		(card) => !opens.has(card) && !marks.includes(card) && !photos.includes(card)
	);
	const isPhoto = new Set(photos);
	const next = random(cards.length, 5);
	const middle = { x: COLS / 2, y: ROWS / 2 };
	/** Beside the opening is nearer than below it: a view is wider than high. */
	const near = (place: Cells) => {
		const { x, y } = centerOf(place);
		return -Math.hypot(x - middle.x, (y - middle.y) * 1.6) - next() * 2;
	};

	function fill(size: number) {
		const block = createBlock(COLS * size, ROWS * size);
		const { width, height } = block;
		const words = first.filter(({ card }) => !marks.includes(card) && !photos.includes(card));
		const slots = first.filter((slot) => !words.includes(slot));
		first.forEach(block.take);
		const add = (card: T, place: Cells) => {
			slots.push({ ...place, card });
			block.take(place);
		};

		// Two photos beside the opening, the others as far from all the rest as they can.
		for (const [i, card] of photos.filter((card) => !opens.has(card)).entries()) {
			const others = slots.filter((slot) => isPhoto.has(slot.card));
			const rate = (place: Cells) => (i < 2 ? near(place) : block.distance(place, others));
			const size = sizeOf(card);
			const some = i < 2 ? [] : block.sample(size, next);
			const place = best(some.length ? some : block.places(size), rate);
			if (!place) return;
			add(card, place);
		}
		// Words from the rows below, near the opening but not in a heap.
		const loose: Slot<T>[] = [];
		for (const card of once) {
			const others = [...words, ...loose];
			const rate = (place: Cells) => near(place) + Math.min(5, block.distance(place, others)) * 1.5;
			const place = best(block.places(sizeOf(card)), rate);
			if (!place) return;
			loose.push({ ...place, card });
			block.take(place);
		}

		// One in the opening counts for two: the first view should not show it again.
		const uses = new Map(marks.map((card) => [card, 0]));
		for (const { card } of slots) if (uses.has(card)) uses.set(card, uses.get(card)! + 2);
		function decorate() {
			const open = new Set(marks);
			while (open.size && block.filled() < FULL && slots.length < MOST * size * size) {
				const least = Math.min(...[...open].map((card) => uses.get(card)!));
				const card = pick(
					[...open].filter((card) => uses.get(card) === least),
					next
				)!;
				const twins = slots.filter((slot) => slot.card === card);
				const place = best(
					block.sample(sizeOf(card), next),
					(place) =>
						Math.min(APART, block.distance(place, twins)) * 3 +
						Math.min(6, block.distance(place, slots))
				);
				if (!place) {
					open.delete(card);
					continue;
				}
				uses.set(card, least + 1);
				add(card, place);
			}
		}
		decorate();
		// Words are only in the first block: the others have drawings in their place.
		[...words, ...loose].forEach(block.free);
		decorate();
		return { width, height, slots, fixed: [...first, ...loose] };
	}

	// Enough block for every card; a heavy one can be longer than the first.
	let size = Math.max(
		2,
		Math.ceil(
			Math.sqrt(
				areaOf([...first, ...photos.map(sizeOf), ...once.map(sizeOf)]) / (COLS * ROWS * 0.45)
			)
		)
	);
	let filled = fill(size);
	while (!filled) filled = fill(++size);
	const { width, height, slots, fixed } = filled;

	const start = fixed.map((slot, i) =>
		lay(slot.card.id, slot.card, slot, random(i, 3), opens.has(slot.card) ? TURN / 2 : TURN)
	);
	return (area: Rect) => {
		// The opening first, also for the keyboard.
		const out: Placed<T>[] = [];
		const within = {
			x: Math.floor(area.left / CELL),
			y: Math.floor(area.top / CELL),
			w: Math.ceil((area.right - area.left) / CELL) + 1,
			h: Math.ceil((area.bottom - area.top) / CELL) + 1
		};
		for (const { card, ...cells } of slots) {
			const from = (at: number, length: number, edge: number, by: number) =>
				at + Math.floor((edge - at - length) / by + 1) * by;
			for (let y = from(cells.y, cells.h, within.y, height); y < within.y + within.h; y += height)
				for (let x = from(cells.x, cells.w, within.x, width); x < within.x + within.w; x += width) {
					const copy = { ...cells, x, y };
					if (!fixed.some((slot) => hits(slot, copy)))
						out.push(lay(`${card.id}--${x}-${y}`, card, copy, random(x, y, 2)));
				}
		}
		out.sort((a, b) => a.y - b.y || a.x - b.x);
		return [...start, ...out].filter((card) => touches(card, area));
	};
}
