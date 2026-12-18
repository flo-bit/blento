/**
 * The freeform Canvas section: an ordinary Cards grid (`preset: 'canvas'`) whose cards keep their
 * grid cells, so a reader that does not know Canvas still shows every card. What Canvas adds lives
 * in `style.canvas`: where each card lies, drawings, text and shapes, the surface and the view a
 * visitor opens on. Records hold integers only, so the scene is stored quantized (`SCALE`).
 *
 * A card placement refers to its node by id. Exactly one placement per card: a card without one is
 * laid out from its grid cell, a placement without its card is dropped. Objects this version cannot
 * read are kept as stored and written back unchanged.
 */
import type { PageNode } from '@atmo-dev/kit/page';
import {
	fitViewport,
	validateObjects,
	type CanvasObject,
	type HostObject,
	type Scene,
	type Viewport
} from '@atmo-dev/canvas/data';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
const int = (value: unknown, fallback: number, min = -1e6, max = 1e6) =>
	typeof value === 'number' && Number.isFinite(value)
		? Math.max(min, Math.min(max, Math.round(value)))
		: fallback;

export const CANVAS_VERSION = 1;
/** World pixels per grid cell, for cards that have no placement yet. */
export const UNIT = 100;
const GAP = 16;
/** Fractional values are stored multiplied by these. */
const POINT = 10;
const FRACTION = 1000;
/** Where ink, text and shapes start: the site's text color, recolored by the theme in CSS. */
export const INK = '#18181b';

export type Surface = { kind: 'infinite' } | { kind: 'fixed'; width: number; height: number };
export type Rect = { x: number; y: number; width: number; height: number };
export interface CanvasOptions {
	surface: Surface;
	/** The part of the world a visitor first sees, fitted to the screen. */
	home?: Rect;
}

export const isCanvas = (node: { preset?: unknown }) => node.preset === 'canvas';
const raw = (node: { style?: unknown }) => obj(obj(node.style).canvas);

export function readOptions(stored: unknown): CanvasOptions {
	const data = obj(stored);
	const surface = obj(data.surface);
	const rect = obj(data.home);
	const home =
		data.home !== undefined
			? {
					x: int(rect.x, 0),
					y: int(rect.y, 0),
					width: int(rect.width, 1200, 16, 1e5),
					height: int(rect.height, 800, 16, 1e5)
				}
			: undefined;
	return {
		surface:
			surface.kind === 'fixed'
				? {
						kind: 'fixed',
						width: int(surface.width, 1200, 16, 16384),
						height: int(surface.height, 800, 16, 16384)
					}
				: { kind: 'infinite' },
		...(home && { home })
	};
}

const REF = /^[a-zA-Z0-9_-]{1,64}$/;
const ENCODED = 'id.';
/**
 * A placement's `ref` is its card's node id. Ids outside Canvas's charset are stored base64url,
 * behind a prefix no plain id has (a plain id never contains a dot).
 */
export function refOf(id: string): string {
	if (REF.test(id)) return id;
	const bytes = new TextEncoder().encode(id);
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return ENCODED + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function idOf(ref: string): string {
	if (!ref.startsWith(ENCODED)) return ref;
	try {
		const binary = atob(ref.slice(ENCODED.length).replace(/-/g, '+').replace(/_/g, '/'));
		return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
	} catch {
		return '';
	}
}

type Cell = { x: number; y: number; width: number; height: number };
function wideCell(node: { placement?: unknown }): Cell | undefined {
	const placement = obj(node.placement);
	const cell = obj(placement.wide ?? placement.default);
	if (!Object.keys(cell).length) return undefined;
	return {
		x: int(cell.x, 0, 0, 48),
		y: int(cell.y, 0, 0, 10000),
		width: int(cell.width, 2, 1, 48),
		height: int(cell.height, 2, 1, 1000)
	};
}

/** A placement for a card that has none: its grid cell, else after everything else. */
export function cellPlacement(id: string, cell: Cell | undefined, index: number): HostObject {
	const at = cell ?? { x: (index % 4) * 2, y: Math.floor(index / 4) * 2, width: 2, height: 2 };
	const ref = refOf(id);
	return host(`card-${ref}`.slice(0, 100), ref, {
		x: at.x * UNIT + GAP / 2,
		y: at.y * UNIT + GAP / 2,
		width: at.width * UNIT - GAP,
		height: at.height * UNIT - GAP
	});
}

export function host(id: string, ref: string, box: Rect, rotation = 0): HostObject {
	return {
		id,
		kind: 'host',
		ref,
		...box,
		rotation,
		fill: 'none',
		stroke: 'none',
		strokeWidth: 0
	};
}

// --- Stored form <-> scene ---------------------------------------------------------------------

/** Ink samples: x and y in tenths of a pixel, pressure in thousandths, the rest as they are. */
const sample = (p: unknown, encode: boolean) =>
	Array.isArray(p)
		? p.map((value, i) => {
				if (typeof value !== 'number') return value;
				if (i > 2) return encode ? Math.round(value) : value;
				const by = i < 2 ? POINT : FRACTION;
				return encode ? Math.round(value * by) : value / by;
			})
		: p;

/** A stored object as Canvas reads it. Unknown fields stay as they are. */
function decodeObject(stored: Data): Data {
	const object: Data = { ...stored };
	if (object.kind === 'host') {
		object.fill ??= 'none';
		object.stroke ??= 'none';
		object.strokeWidth ??= 0;
	}
	object.rotation ??= 0;
	if (object.kind === 'draw') {
		if (Array.isArray(object.points)) object.points = object.points.map((p) => sample(p, false));
		const brush = obj(object.brush);
		object.brush = {
			...brush,
			thinning: Number(brush.thinning) / FRACTION,
			smoothing: Number(brush.smoothing) / FRACTION,
			streamline: Number(brush.streamline) / FRACTION
		};
	}
	return object;
}

/** Records have no fractions: every number, at any depth, rounded. */
const integers = (value: unknown): unknown =>
	typeof value === 'number'
		? Math.round(value)
		: Array.isArray(value)
			? value.map(integers)
			: value && typeof value === 'object'
				? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, integers(v)]))
				: value;

/** A Canvas object as records store it: integers only, no host defaults. */
function encodeObject(object: CanvasObject | Data): Data {
	const stored: Data = {};
	for (const [key, value] of Object.entries(object)) {
		if (key === 'points' && Array.isArray(value)) stored.points = value.map((p) => sample(p, true));
		else if (key === 'brush' && value && typeof value === 'object') {
			const brush: Data = { ...(value as Data) };
			for (const part of ['thinning', 'smoothing', 'streamline'])
				if (typeof brush[part] === 'number') brush[part] = Math.round(brush[part] * FRACTION);
			stored.brush = brush;
		} else stored[key] = integers(value);
	}
	if (object.kind === 'host') {
		if (stored.fill === 'none') delete stored.fill;
		if (stored.stroke === 'none') delete stored.stroke;
		if (stored.strokeWidth === 0) delete stored.strokeWidth;
	}
	if (stored.rotation === 0 && object.kind !== 'line') delete stored.rotation;
	return stored;
}

export interface CanvasState {
	scene: Scene;
	options: CanvasOptions;
	/** Stored objects this version cannot draw: written back unchanged. */
	kept: Data[];
}

/**
 * The scene of a Canvas section with the cards it has. One placement per card, in stored order,
 * then cards without one, from their grid cells.
 */
export function readCanvas(
	section: { id: string; style?: unknown; children?: unknown },
	cards: { id: string; placement?: unknown }[] = (Array.isArray(section.children)
		? section.children
		: []) as PageNode[],
	/** The page it is on: scenes of same-named sections on two pages are told apart. */
	page = ''
): CanvasState {
	const data = raw(section);
	const options = readOptions(data);
	const ids = new Set(cards.map((card) => refOf(card.id)));
	const placed = new Set<string>();
	const objects: CanvasObject[] = [];
	const kept: Data[] = [];
	const seen = new Set<string>();
	for (const entry of Array.isArray(data.objects) ? data.objects : []) {
		const stored = obj(entry);
		const object = decodeObject(stored);
		try {
			if (typeof object.id !== 'string' || seen.has(object.id)) throw new Error('id');
			validateObjects([object], {});
		} catch {
			kept.push(stored);
			continue;
		}
		seen.add(object.id as string);
		if (object.kind === 'host') {
			const ref = object.ref as string;
			// A placement whose card is gone, or a second one of the same card.
			if (!ids.has(ref) || placed.has(ref)) continue;
			placed.add(ref);
		}
		objects.push(object as unknown as CanvasObject);
	}
	cards.forEach((card, index) => {
		if (placed.has(refOf(card.id))) return;
		let placement = cellPlacement(card.id, wideCell(card), index);
		while (seen.has(placement.id)) placement = { ...placement, id: `${placement.id}-` };
		seen.add(placement.id);
		objects.push(placement);
	});
	const surface = options.surface;
	return {
		scene: {
			format: 'atmo-canvas',
			version: 1,
			id: `canvas-${page ? `${page}-` : ''}${section.id}`.slice(0, 100),
			artboard:
				surface.kind === 'fixed'
					? { width: surface.width, height: surface.height, background: '#ffffff' }
					: null,
			objects,
			assets: {}
		},
		options,
		kept
	};
}

/** `style.canvas` for a scene. Other fields of the stored value stay. */
export function writeCanvas(
	stored: unknown,
	scene: Scene,
	options: CanvasOptions,
	kept: Data[] = []
): Data {
	const value: Data = { ...obj(stored), version: CANVAS_VERSION };
	value.surface =
		options.surface.kind === 'fixed'
			? {
					kind: 'fixed',
					width: Math.round(options.surface.width),
					height: Math.round(options.surface.height)
				}
			: { kind: 'infinite' };
	if (options.home)
		value.home = {
			x: Math.round(options.home.x),
			y: Math.round(options.home.y),
			width: Math.max(16, Math.round(options.home.width)),
			height: Math.max(16, Math.round(options.home.height))
		};
	else delete value.home;
	value.objects = [...scene.objects.map(encodeObject), ...kept];
	return value;
}

/** The section with a new `style.canvas`; children, cells and every other field stay. */
export function withCanvas(section: PageNode, canvas: Data): PageNode {
	return { ...section, style: { ...section.style, canvas } as PageNode['style'] };
}

// --- Camera ------------------------------------------------------------------------------------

const boundsOf = (objects: CanvasObject[]): Rect | undefined => {
	if (!objects.length) return undefined;
	let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
	for (const o of objects) {
		left = Math.min(left, o.x);
		top = Math.min(top, o.y);
		right = Math.max(right, o.x + o.width);
		bottom = Math.max(bottom, o.y + o.height);
	}
	return { x: left, y: top, width: right - left, height: bottom - top };
};

/** What the view opens on: the authored view, else the paper, else everything. */
export function homeRect({ scene, options }: Pick<CanvasState, 'scene' | 'options'>): Rect {
	if (options.home) return options.home;
	if (options.surface.kind === 'fixed')
		return { x: 0, y: 0, width: options.surface.width, height: options.surface.height };
	return boundsOf(scene.objects) ?? { x: 0, y: 0, width: 1200, height: 800 };
}

/** The opening camera for a view of this size: the same in the editor, Preview and the site. */
export function homeView(rect: Rect, width: number, height: number, padding = 16): Viewport {
	const fitted = fitViewport(rect, Math.max(1, width), Math.max(1, height), padding);
	// A wide opening on a narrow screen: no smaller than readable, its middle in the middle and
	// its sides cut, as long as its height still fits.
	const tall = (height - padding * 2) / Math.max(1, rect.height);
	const scale = Math.max(fitted.scale, Math.min(READABLE, tall));
	if (scale === fitted.scale) return fitted;
	return {
		x: width / 2 - (rect.x + rect.width / 2) * scale,
		y: height / 2 - (rect.y + rect.height / 2) * scale,
		scale
	};
}
/** Below this, a card's words are hard to read. */
const READABLE = 0.55;

/** The world rectangle a camera shows, for "Start here". */
export function visibleRect(view: Viewport, width: number, height: number, padding = 16): Rect {
	return {
		x: (padding - view.x) / view.scale,
		y: (padding - view.y) / view.scale,
		width: Math.max(16, (width - padding * 2) / view.scale),
		height: Math.max(16, (height - padding * 2) / view.scale)
	};
}

// --- Cards in and out --------------------------------------------------------------------------

/** The section with a new card, placed with its middle at `at` (world pixels), in one change. */
export function placeCard(
	section: PageNode,
	card: PageNode,
	at?: { x: number; y: number }
): PageNode {
	const children = [...(section.children ?? []), card];
	const state = readCanvas(section, section.children ?? []);
	const cell = wideCell(card);
	const width = (cell?.width ?? 2) * UNIT - GAP;
	const height = (cell?.height ?? 2) * UNIT - GAP;
	const middle =
		at ??
		(() => {
			const home = homeRect(state);
			return { x: home.x + home.width / 2, y: home.y + home.height / 2 };
		})();
	const ref = refOf(card.id);
	let id = `card-${ref}`.slice(0, 96);
	while (state.scene.objects.some((o) => o.id === id)) id = `${id}-`;
	const objects = [
		...state.scene.objects,
		host(id, ref, { x: middle.x - width / 2, y: middle.y - height / 2, width, height })
	];
	return withCanvas(
		{ ...section, children },
		writeCanvas(raw(section), { ...state.scene, objects }, state.options, state.kept)
	);
}

/** The section without a card and its placement, in one change. */
export function dropCard(section: PageNode, id: string): PageNode {
	const state = readCanvas(section);
	const objects = state.scene.objects.filter((o) => o.kind !== 'host' || o.ref !== refOf(id));
	return withCanvas(
		{ ...section, children: (section.children ?? []).filter((child) => child.id !== id) },
		writeCanvas(raw(section), { ...state.scene, objects }, state.options, state.kept)
	);
}

/** Where the world's content lies, with room around it: what a read-only view lays out once. */
export function worldRect({ scene, options }: Pick<CanvasState, 'scene' | 'options'>): Rect {
	const parts = [homeRect({ scene, options }), boundsOf(scene.objects)].filter(
		(rect): rect is Rect => !!rect
	);
	if (options.surface.kind === 'fixed')
		parts.push({ x: 0, y: 0, width: options.surface.width, height: options.surface.height });
	const left = Math.min(...parts.map((r) => r.x));
	const top = Math.min(...parts.map((r) => r.y));
	const right = Math.max(...parts.map((r) => r.x + r.width));
	const bottom = Math.max(...parts.map((r) => r.y + r.height));
	// Turned cards reach a little past their boxes.
	const pad = 160;
	return {
		x: Math.floor(left - pad),
		y: Math.floor(top - pad),
		width: Math.ceil(right - left + pad * 2),
		height: Math.ceil(bottom - top + pad * 2)
	};
}

/** An accessible name for a card on the canvas, from what it shows. */
export function cardLabel(item: { cardType: string; cardData?: unknown }): string {
	const data = obj(item.cardData);
	for (const key of ['title', 'label', 'name', 'text', 'alt', 'platform', 'timezone', 'href']) {
		const value = data[key];
		if (typeof value === 'string' && value.trim())
			return value.trim().replace(/\s+/g, ' ').slice(0, 80);
	}
	return item.cardType === 'image' ? 'Photo' : 'Card';
}

/**
 * The section after its cards got new ids (a copy to another page): placements follow their cards.
 * Everything else in the stored scene stays as it is.
 */
export function remapRefs(section: PageNode, ids: Map<string, string>): PageNode {
	const stored = raw(section);
	if (!Array.isArray(stored.objects)) return section;
	const objects = stored.objects.map((entry) => {
		const object = obj(entry);
		if (object.kind !== 'host' || typeof object.ref !== 'string') return entry;
		const id = ids.get(idOf(object.ref));
		return id ? { ...object, ref: refOf(id) } : entry;
	});
	return withCanvas(section, { ...stored, objects });
}
