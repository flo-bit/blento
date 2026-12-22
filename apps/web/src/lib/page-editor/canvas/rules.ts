/**
 * Grid rules: where a dragged card lands (columns in
 * pairs, a swap with a card of its size on its row, else above or below the card under it), how a
 * resize snaps, and the size limits of a card type. Pure; the core's `setCell` then pushes and
 * compacts the others (`fixGridFor`).
 */
import type { Cell } from '../document.ts';

export const COLS = 8;

/** A card type's size limits, as Blento's definitions give them (`minW`, `maxH`, …). */
export interface SizeLimits {
	minW?: number;
	minH?: number;
	maxW?: number;
	maxH?: number;
	canResize?: boolean;
}

export interface Bounds {
	minW: number;
	minH: number;
	maxW: number;
	maxH: number;
}

/**
 * In the arrangement's units: the phone arrangement (`default`) has twice the units of the
 * desktop one, and its minimum doubles with it.
 */
export function boundsOf(limits: SizeLimits | undefined, phone: boolean): Bounds {
	const mult = phone ? 2 : 1;
	return {
		minW: (limits?.minW ?? 2) * mult,
		minH: (limits?.minH ?? 2) * mult,
		maxW: limits?.maxW ?? COLS,
		maxH: limits?.maxH ?? (phone ? 12 : 6)
	};
}

/** The size a resize from `from` by `dx`, `dy` units ends at: widths in pairs (fours on a phone). */
export function resized(from: Cell, dx: number, dy: number, bounds: Bounds, phone: boolean): Cell {
	const pair = phone ? 4 : 2;
	let width = Math.round((from.width + Math.round(dx)) / pair) * pair;
	let height = from.height + Math.round(dy);
	width = Math.max(bounds.minW, Math.min(bounds.maxW, width));
	height = Math.max(bounds.minH, Math.min(bounds.maxH, height));
	return { ...from, width, height, x: Math.min(from.x, Math.max(0, COLS - width)) };
}

/** The four size presets (desktop units), as the current editors offer them. */
export const PRESETS = [
	{ label: 'Small', w: 2, h: 2 },
	{ label: 'Wide', w: 4, h: 2 },
	{ label: 'Tall', w: 2, h: 4 },
	{ label: 'Large', w: 4, h: 4 }
] as const;

/** The presets a card type allows (`canSetSize`), with their size in the arrangement's units. */
export function presetsFor(limits: SizeLimits | undefined, phone: boolean) {
	if (limits?.canResize === false) return [];
	const { minW, minH, maxW, maxH } = boundsOf(limits, false);
	const mobileMaxH = limits?.maxH ?? 12;
	const unit = phone ? 2 : 1;
	return PRESETS.filter(({ w, h }) =>
		phone
			? w >= minW && w * 2 <= maxW && h >= minH && h * 2 <= mobileMaxH
			: w >= minW && w <= maxW && h >= minH && h <= maxH
	).map((preset) => ({ ...preset, width: preset.w * unit, height: preset.h * unit }));
}

/** A card where a drag started: its id and its cell then. */
export interface Placed {
	id: string;
	cell: Cell;
}

/** Remembered between pointer moves, so a card doesn't flip above/below at the midline. */
export interface Hysteresis {
	target: string | null;
	placement: 'above' | 'below' | null;
}

export interface Drop {
	x: number;
	y: number;
	/** A card of the same size on the same row: it takes the dragged card's place. */
	swap: string | null;
	placement: 'above' | 'below' | null;
}

/**
 * Where a dragged card goes (Blento's `getGridPosition`), with `at` its top-left corner in grid
 * units (unrounded) and `cards` every card of the grid where it was when the drag started.
 */
export function dropOf(
	dragged: Placed,
	at: { x: number; y: number },
	cards: readonly Placed[],
	phone: boolean,
	memory: Hysteresis
): Drop {
	const { width, height } = dragged.cell;
	let x = Math.max(0, Math.min(COLS - width, Math.round(at.x)));
	x = Math.floor(x / 2) * 2;
	let y = Math.max(0, Math.round(at.y));
	if (phone) y = Math.floor(y / 2) * 2;

	const centerX = x + width / 2;
	const centerY = y + height / 2;
	let swap: string | null = null;
	let placement: 'above' | 'below' | null = null;

	for (const other of cards) {
		if (other.id === dragged.id) continue;
		const box = other.cell;
		const inside =
			centerX >= box.x &&
			centerX < box.x + box.width &&
			centerY >= box.y &&
			centerY < box.y + box.height;
		if (!inside) continue;
		if (width === box.width && height === box.height && dragged.cell.y === box.y) {
			swap = other.id;
			x = box.x;
			y = box.y;
			memory.target = other.id;
			memory.placement = null;
		} else {
			if (y < dragged.cell.y) placement = 'above';
			else {
				const middle = box.y + box.height / 2;
				const slack = 0.3;
				if (memory.target === other.id && memory.placement) {
					placement =
						memory.placement === 'above'
							? centerY > middle + slack
								? 'below'
								: 'above'
							: centerY < middle - slack
								? 'above'
								: 'below';
				} else placement = centerY < middle ? 'above' : 'below';
			}
			memory.target = other.id;
			memory.placement = placement;
			y = placement === 'above' ? box.y : box.y + box.height;
		}
		break;
	}
	if (!swap && !placement) {
		memory.target = null;
		memory.placement = null;
	}
	return { x, y, swap, placement };
}

/** One keyboard step: a column pair across, one row down (two on a phone); resizes by a pair. */
export function nudged(
	from: Cell,
	dx: number,
	dy: number,
	resize: boolean,
	bounds: Bounds,
	phone: boolean
): Cell {
	if (resize) {
		const pair = phone ? 4 : 2;
		const width = Math.max(bounds.minW, Math.min(bounds.maxW, from.width + dx * pair));
		const height = Math.max(bounds.minH, Math.min(bounds.maxH, from.height + dy));
		return { ...from, width, height, x: Math.min(from.x, Math.max(0, COLS - width)) };
	}
	return {
		...from,
		x: Math.max(0, Math.min(COLS - from.width, from.x + dx * 2)),
		y: Math.max(0, from.y + dy * (phone ? 2 : 1))
	};
}

/**
 * After a card is deleted: the cards under it rise into the room it left, and the cards under
 * those follow by as much. Straight up only, never further than the room that opened and never
 * through another card, so gaps that were already there stay. Returns only the cards that moved.
 */
export function risen(cards: readonly Placed[], gone: Cell): Placed[] {
	const cells = new Map(cards.map((card) => [card.id, card.cell]));
	const opened = [{ cell: gone, rise: gone.height }];
	const moved: Placed[] = [];
	const columns = (a: Cell, b: Cell) => a.x < b.x + b.width && b.x < a.x + a.width;
	for (const card of [...cards].sort((a, b) => a.cell.y - b.cell.y || a.cell.x - b.cell.x)) {
		const from = card.cell;
		const room = Math.max(
			0,
			...opened
				.filter((above) => columns(from, above.cell) && from.y >= above.cell.y + above.cell.height)
				.map((above) => above.rise)
		);
		let rise = 0;
		for (let next = 1; next <= room && next <= from.y; next++) {
			const y = from.y - next;
			const blocked = [...cells].some(
				([id, other]) =>
					id !== card.id && columns(from, other) && y < other.y + other.height && other.y < from.y
			);
			if (blocked) break;
			rise = next;
		}
		if (!rise) continue;
		const cell = { ...from, y: from.y - rise };
		cells.set(card.id, cell);
		opened.push({ cell: from, rise });
		moved.push({ id: card.id, cell });
	}
	return moved;
}
