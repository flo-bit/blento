/**
 * The cards of a `page.atmo` page as the Bento editor edits them: each card is a live view over
 * its node in the page record (`NodeCard`).
 *
 * - The cell is the node's `placement#gridCell`: moving or resizing a card writes it at once.
 * - The colour is the node's `style.surface` and `style.color`, also written at once.
 * - The card's settings (`cardData`, the vocabulary of the card components and their settings
 *   panels) are turned into node fields by the card's kind (`kinds.ts`). `commit` writes what
 *   changed as the difference between the parts before and after, so a field the card does not
 *   know stays as it is, and a node whose settings did not change is never touched.
 *
 * Grids are the only section this editor edits cards in; other sections are shown as published
 * and kept as stored (`sections.ts` is where other section editors plug in).
 */
import { toColor } from '@atmo-dev/kit/page';
import type { Todo } from '@blento/legacy-migrate';
import type { Item } from '#lib/types.ts';
import { readNode, type AnyNode, type ItemContext } from '#lib/page/bridge/item.ts';
import type { Leaf } from '#lib/page/types.ts';
import {
	CARD_KINDS,
	kindForNew,
	kindOf,
	PART_KEYS,
	TEXT_STYLE_KEYS,
	UNKNOWN,
	type CardKind,
	type Parts
} from '#lib/page/bridge/kinds.ts';
import { bentoGrids, type EditorDoc, type PageDoc } from './tree.ts';

type Data = Record<string, unknown>;

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const isPlain = (value: unknown): value is Data =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const isBlob = (value: unknown) => isPlain(value) && value.$type === 'blob';
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value.trim() !== '' ? value : undefined;
const truncate = (value: string | undefined, graphemes: number) => {
	if (value === undefined) return undefined;
	const chars = Array.from(value);
	return chars.length > graphemes ? chars.slice(0, graphemes - 1).join('') + '…' : value;
};

/** Deep equality of stored values; key order and absent-or-undefined do not matter. */
export function sameValue(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;
	if (Array.isArray(a)) {
		const other = b as unknown[];
		return a.length === other.length && a.every((value, index) => sameValue(value, other[index]));
	}
	const left = a as Data;
	const right = b as Data;
	const keys = [...Object.keys(left), ...Object.keys(right)];
	for (const key of keys.filter((name, index) => keys.indexOf(name) === index)) {
		if (left[key] === undefined && right[key] === undefined) continue;
		if (!sameValue(left[key], right[key])) return false;
	}
	return true;
}

// ---------------------------------------------------------------------------------------------
// Writing node fields

const CELL_MAX = { x: 47, y: 10000, width: 48, height: 1000 };
const clampInt = (value: unknown, min: number, max: number) =>
	Math.min(Math.max(Number.isFinite(value) ? Math.round(value as number) : min, min), max);

export interface Cell {
	x: number;
	y: number;
	w: number;
	h: number;
	mobileX: number;
	mobileY: number;
	mobileW: number;
	mobileH: number;
}
export const CELL_KEYS = ['x', 'y', 'w', 'h', 'mobileX', 'mobileY', 'mobileW', 'mobileH'] as const;

/** The editor's two arrangements: `wide` is the desktop one, `default` the narrow one. */
export function writeCell(node: AnyNode, cell: Cell): void {
	const at = (x: number, y: number, width: number, height: number) => ({
		x: clampInt(x, 0, CELL_MAX.x),
		y: clampInt(y, 0, CELL_MAX.y),
		width: clampInt(width, 1, CELL_MAX.width),
		height: clampInt(height, 1, CELL_MAX.height)
	});
	node.placement = {
		...obj(node.placement),
		$type: 'page.atmo.placement#gridCell',
		default: at(cell.mobileX, cell.mobileY, cell.mobileW, cell.mobileH),
		wide: at(cell.x, cell.y, cell.w, cell.h)
	};
}

function readCell(node: AnyNode): Cell {
	const placement = obj(node.placement);
	const of = (key: 'default' | 'wide') => {
		const cell = obj(placement[key] ?? placement.default);
		const int = (value: unknown, fallback: number) =>
			typeof value === 'number' && Number.isInteger(value) ? value : fallback;
		return {
			x: int(cell.x, 0),
			y: int(cell.y, 0),
			w: int(cell.width, 2),
			h: int(cell.height, 2)
		};
	};
	const wide = of('wide');
	const narrow = of('default');
	return {
		...wide,
		mobileX: narrow.x,
		mobileY: narrow.y,
		mobileW: narrow.w,
		mobileH: narrow.h
	};
}

function setStyle(node: AnyNode, change: (style: Data) => void): void {
	const style = { ...obj(node.style) };
	change(style);
	if (Object.keys(style).length) node.style = style;
	else delete node.style;
}

/** The card colour as `style.surface` and `style.color`. */
export function writeColor(node: AnyNode, color: string | undefined): void {
	setStyle(node, (style) => {
		if (color === 'base' || color === 'transparent' || color === 'accent') {
			style.surface = color;
			delete style.color;
			return;
		}
		const value = toColor(color);
		// A colour this editor cannot name (the reading's `custom`) stays as stored.
		if (!value && color) return;
		delete style.surface;
		delete style.color;
		if (value) {
			style.surface = 'accent';
			style.color = value;
		}
	});
}

/**
 * Writes into `target` what changed between two sets of parts, and nothing else: a changed field
 * is set, a removed one deleted, and an object both have (with the same `$type`) is entered, so
 * fields of the node that the card does not know stay where they are.
 */
function patch(target: Data, before: Data, after: Data, keys: Iterable<string>): void {
	for (const key of keys) {
		const from = before[key];
		const to = after[key];
		if (sameValue(from, to)) continue;
		const inside = target[key];
		if (isPlain(from) && isPlain(to) && isPlain(inside) && from.$type === to.$type && !isBlob(to)) {
			patch(inside, from, to, [...Object.keys(from), ...Object.keys(to)]);
			continue;
		}
		if (to === undefined) delete target[key];
		else target[key] = to;
		// Another image: the stored aspect ratio described the old one.
		if (key === 'image' && isBlob(to) && after.aspectRatio === undefined) delete target.aspectRatio;
	}
}

function writeParts(node: AnyNode, before: Parts, after: Parts): void {
	patch(node, before as Data, after as Data, PART_KEYS);
	if (node.kind === undefined) node.kind = 'leaf';
	const from = obj(before.style);
	const to = obj(after.style);
	setStyle(node, (style) => patch(style, from, to, TEXT_STYLE_KEYS));
}

/** A whole node for a new card. */
function newNode(id: string, kind: CardKind, data: Data, parts: Parts, cell: Cell, color?: string) {
	const { kind: nodeKind, style, ...rest } = parts;
	const node: AnyNode = { id, kind: nodeKind ?? 'leaf' } as AnyNode;
	if ((kind.caption ?? 'label') === 'label') {
		const label = truncate(str(data.label), 300);
		if (label) node.label = label;
	}
	for (const [key, value] of Object.entries(rest)) if (value !== undefined) node[key] = value;
	writeCell(node, cell);
	writeColor(node, color);
	setStyle(node, (own) => Object.assign(own, style));
	return node;
}

// ---------------------------------------------------------------------------------------------
// Cards

export interface CardContext extends Omit<ItemContext, 'todo'> {
	/** True for a card type that has a component (`#lib/cards`). */
	known: (cardType: string) => boolean;
}

const plain = (value: unknown) => JSON.parse(JSON.stringify(value ?? {})) as Data;

/**
 * One card of a grid: the node it is (null while it is a draft that cannot be stored yet), its
 * kind, and the settings and look the card components edit. Cell and colour write through.
 */
export class NodeCard implements Item {
	readonly id: string;
	sectionId: string;
	node: AnyNode | null;
	kind: CardKind = $state.raw(UNKNOWN);
	cardType: string = $state('');
	cardData: Data = $state({});
	page?: string;
	/** How the page draws this card when the editor shows it as published (`body`). */
	leaf: Leaf | null;
	#cell: Cell = $state({ x: 0, y: 0, w: 2, h: 2, mobileX: 0, mobileY: 0, mobileW: 4, mobileH: 4 });
	#color: string | undefined = $state();
	/** The settings as last written into the node. */
	written: string;

	constructor(init: {
		id: string;
		sectionId: string;
		node: AnyNode | null;
		kind: CardKind;
		cardType: string;
		cardData: Data;
		cell: Cell;
		color?: string;
		leaf?: Leaf | null;
		page?: string;
	}) {
		this.id = init.id;
		this.sectionId = init.sectionId;
		this.node = init.node;
		this.kind = init.kind;
		this.cardType = init.cardType;
		this.cardData = init.cardData;
		this.#cell = { ...init.cell };
		this.#color = init.color;
		this.leaf = init.leaf ?? null;
		this.page = init.page;
		this.written = this.settings();
	}

	/** Editable beyond its cell. */
	get editable(): boolean {
		return this.kind.level !== 'cell';
	}

	/** Shown as the published page shows it, not by its card component. */
	get drawnAsPage(): boolean {
		return !!this.node && (this.kind.body?.(this.node, this.cardData) ?? false);
	}

	settings(): string {
		return JSON.stringify([this.cardType, this.cardData]);
	}

	#setCell(key: keyof Cell, value: number) {
		if (this.#cell[key] === value) return;
		this.#cell[key] = value;
		if (this.node) writeCell(this.node, this.#cell);
	}

	get x() {
		return this.#cell.x;
	}
	set x(value) {
		this.#setCell('x', value);
	}
	get y() {
		return this.#cell.y;
	}
	set y(value) {
		this.#setCell('y', value);
	}
	get w() {
		return this.#cell.w;
	}
	set w(value) {
		this.#setCell('w', value);
	}
	get h() {
		return this.#cell.h;
	}
	set h(value) {
		this.#setCell('h', value);
	}
	get mobileX() {
		return this.#cell.mobileX;
	}
	set mobileX(value) {
		this.#setCell('mobileX', value);
	}
	get mobileY() {
		return this.#cell.mobileY;
	}
	set mobileY(value) {
		this.#setCell('mobileY', value);
	}
	get mobileW() {
		return this.#cell.mobileW;
	}
	set mobileW(value) {
		this.#setCell('mobileW', value);
	}
	get mobileH() {
		return this.#cell.mobileH;
	}
	set mobileH(value) {
		this.#setCell('mobileH', value);
	}

	get color(): string | undefined {
		return this.#color;
	}
	set color(value: string | undefined) {
		if (this.#color === value) return;
		this.#color = value;
		if (this.node && this.editable) writeColor(this.node, value);
	}

	get cell(): Cell {
		return { ...this.#cell };
	}

	/** The card as a plain legacy `Item` (for `$state.snapshot`, layout copies and logs). */
	toJSON(): Item {
		return {
			id: this.id,
			...this.#cell,
			cardType: this.cardType,
			cardData: plain(this.cardData),
			color: this.#color,
			sectionId: this.sectionId,
			page: this.page
		};
	}
}

/** A node read as a card, as the published page reads it (`readNode`). */
export function cardOf(
	node: AnyNode,
	sectionId: string,
	ctx: ItemContext & Pick<CardContext, 'known'>
): NodeCard {
	let read: ReturnType<typeof readNode> = null;
	try {
		read = readNode(node, ctx);
	} catch {
		// A node this renderer cannot read is shown as unsupported and kept as it is.
	}
	if (!read) {
		const cell = readCell(node);
		return new NodeCard({
			id: node.id,
			sectionId,
			node,
			kind: UNKNOWN,
			cardType: 'atmo',
			cardData: {},
			cell,
			leaf: {
				type: 'leaf',
				id: node.id,
				item: { id: node.id, ...cell, cardType: 'atmo', cardData: {} },
				body: { kind: 'fallback', title: 'Unsupported content' }
			}
		});
	}
	const { leaf } = read;
	let kind = kindOf(read.kind);
	const data: Data = { ...plain(leaf.item.cardData), ...plain(kind.read?.(node)) };
	for (const key of Object.keys(data)) if (data[key] === undefined) delete data[key];
	// The card's own ladder gives a latest-post card without a caption a default one; a stored
	// node without a label has none.
	if (leaf.item.cardType === 'latestPost' && data.label === undefined) data.label = '';
	// A card type without a component, drawn by its component: shown as the page shows it.
	if (!kind.body && !ctx.known(leaf.item.cardType)) kind = UNKNOWN;
	return new NodeCard({
		id: node.id,
		sectionId,
		node,
		kind,
		cardType: leaf.item.cardType,
		cardData: data,
		cell: readCell(node),
		color: leaf.item.color,
		leaf
	});
}

// ---------------------------------------------------------------------------------------------
// The page

export interface Draft {
	id: string;
	cardType: string;
	message: string;
}

export interface CommitResult {
	/** Cards the page cannot hold yet (an image whose file is still to upload). */
	drafts: Draft[];
	/** The cards, with every new card now a `NodeCard`; the same array when nothing was added. */
	cards: Item[];
}

/** The editable grids of one page, and their cards. */
export class PageCards {
	readonly doc: EditorDoc;
	readonly page: PageDoc;
	readonly ctx: CardContext;

	constructor(doc: EditorDoc, page: PageDoc, ctx: CardContext) {
		this.doc = doc;
		this.page = page;
		this.ctx = ctx;
	}

	get grids(): AnyNode[] {
		return bentoGrids(this.page.value);
	}

	#tasks(): Todo[] {
		return this.doc.todo.filter((task) => task.page === this.page.key);
	}

	/** Every child of every editable grid as a card. */
	open(): NodeCard[] {
		const ctx = { ...this.ctx, did: this.doc.did, todo: this.#tasks() };
		return this.grids.flatMap((grid) =>
			(grid.children ?? []).map((node) => cardOf(node, grid.id, ctx))
		);
	}

	#parts(kind: CardKind, id: string, data: Data): { parts: Parts | string; todo: Todo[] } {
		const todo: Todo[] = [];
		if (!kind.parts) return { parts: {}, todo };
		const parts = kind.parts(plain(data), {
			did: this.doc.did,
			page: this.page.key,
			node: id,
			todo
		});
		return { parts, todo };
	}

	/** Replaces the tasks of `before` with those of `after`; tasks not from either stay. */
	#swapTasks(before: Todo[], after: Todo[]) {
		const key = (task: Todo) => JSON.stringify(task);
		const old = before.map(key);
		const next = after.map(key);
		this.doc.todo = this.doc.todo.filter(
			(task) => !old.includes(key(task)) || next.includes(key(task))
		);
		const have = this.doc.todo.map(key);
		for (const task of after) if (!have.includes(key(task))) this.doc.todo.push(task);
	}

	/** Writes a card's changed settings into its node. Returns why it cannot, if it cannot. */
	#write(card: NodeCard): string | undefined {
		const node = card.node!;
		const now = card.settings();
		if (now === card.written || !card.editable) return;
		const [beforeType, beforeData] = JSON.parse(card.written) as [string, Data];
		const kind =
			beforeType === card.cardType
				? card.kind
				: (kindForNew(card.cardType, card.cardData) ?? card.kind);
		const before = this.#parts(card.kind, card.id, beforeData);
		const after = this.#parts(kind, card.id, card.cardData);
		if (typeof after.parts === 'string') return after.parts;
		if (typeof before.parts === 'string') {
			// Never stored with these settings: the node is written as a whole.
			writeParts(node, node as Parts, after.parts);
		} else {
			writeParts(node, before.parts, after.parts);
		}
		if ((kind.caption ?? 'label') === 'label') {
			const label = truncate(str(card.cardData.label), 300);
			if (label) node.label = label;
			else delete node.label;
		}
		this.#swapTasks(typeof before.parts === 'string' ? [] : before.todo, after.todo);
		card.kind = kind;
		card.written = now;
	}

	/**
	 * Writes every card into the page: new cards become nodes, removed ones leave, changed settings
	 * are written. Cells and colours of existing cards are written as they change.
	 */
	commit(cards: Item[]): CommitResult {
		const drafts: Draft[] = [];
		const grids = this.grids;
		const byId = (id: string) => cards.find((card) => card.id === id);
		const dropTasks = (id: string) => {
			this.doc.todo = this.doc.todo.filter(
				(task) => !(task.page === this.page.key && task.node === id)
			);
		};

		for (const grid of grids) {
			const children = grid.children ?? [];
			const kept = children.filter(
				(node) => byId(node.id) instanceof NodeCard && byId(node.id)!.sectionId === grid.id
			);
			if (kept.length !== children.length) {
				// A card moved to another grid keeps its tasks; it is added there below.
				for (const node of children) if (!kept.includes(node) && !byId(node.id)) dropTasks(node.id);
				grid.children = kept;
			}
		}
		// Local to this commit, never read reactively.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const placed = new Set(grids.flatMap((grid) => (grid.children ?? []).map((node) => node.id)));

		let next: Item[] = cards;
		cards.forEach((card, index) => {
			if (card instanceof NodeCard && card.node) {
				// Moved to another grid: the same node, in its new grid, with its cell as it is now.
				const home = grids.find((grid) => grid.id === card.sectionId);
				if (!placed.has(card.id) && home) {
					writeCell(card.node, card.cell);
					home.children = [...(home.children ?? []), card.node];
					placed.add(card.id);
				}
				const message = this.#write(card);
				if (message) drafts.push({ id: card.id, cardType: card.cardType, message });
				return;
			}
			const grid = grids.find((node) => node.id === card.sectionId) ?? grids[0];
			if (!grid) return;
			const data = plain(card.cardData);
			const kind = kindForNew(card.cardType, data);
			if (!kind) {
				drafts.push({
					id: card.id,
					cardType: card.cardType,
					message: `no page.atmo form for ${card.cardType}`
				});
				return;
			}
			const { parts, todo } = this.#parts(kind, card.id, data);
			if (typeof parts === 'string') {
				drafts.push({ id: card.id, cardType: card.cardType, message: parts });
				return;
			}
			const cell: Cell = {
				x: card.x,
				y: card.y,
				w: card.w,
				h: card.h,
				mobileX: card.mobileX,
				mobileY: card.mobileY,
				mobileW: card.mobileW,
				mobileH: card.mobileH
			};
			const node = newNode(card.id, kind, data, parts, cell, card.color);
			grid.children = [...(grid.children ?? []), node];
			dropTasks(card.id);
			this.doc.todo.push(...todo);
			const adopted =
				card instanceof NodeCard
					? Object.assign(card, { node })
					: new NodeCard({
							id: card.id,
							sectionId: grid.id,
							node,
							kind,
							cardType: card.cardType,
							cardData: card.cardData,
							cell,
							color: card.color,
							page: card.page
						});
			adopted.kind = kind;
			adopted.written = adopted.settings();
			if (next === cards) next = [...cards];
			next[index] = adopted;
		});
		return { drafts, cards: next };
	}
}

/** The kinds the registry knows, for tests and the report. */
export const KINDS = CARD_KINDS;
