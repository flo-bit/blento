// Positions are centers in thousandths of the sheet; width is relative to sheet width.
// Keys belong to this block only. Slots, unlike node IDs, survive a whole-section copy.
import { pin, type Pin } from '../stickers/records.ts';
export const ratios = { landscape: 4 / 3, square: 1, portrait: 3 / 4, wide: 16 / 9 };
export const forms = ['disc', 'square', 'star', 'burst', 'heart', 'tape'] as const;
export const faces = ['Poster', 'Editorial', 'Typewriter', 'Simple'] as const;
export type Kind = 'photo' | 'type' | (typeof forms)[number];
export interface Piece {
	key: string;
	sheet: string;
	kind: Kind;
	slot: number;
	x: number;
	y: number;
	width: number;
	angle: number;
	locked: boolean;
	color: string;
	face: (typeof faces)[number];
	href: string;
	sticker?: Pin;
}
export interface Scene {
	sheets: string[];
	pieces: Piece[];
}
export const maxSheets = 32;
export const maxPieces = 180;
export const clamp = (n: number, min: number, max: number) =>
	Math.round(Math.max(min, Math.min(n, max)));
const number = (v: unknown, lo: number, hi: number, initial: number) =>
	typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : initial;
const key = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
export const color = (v: unknown, fallback: string) =>
	typeof v === 'string' && /^#[\da-f]{6}$/i.test(v) ? v : fallback;
export function paper(options: Record<string, unknown>, zine: boolean) {
	const ratio = options.ratio;
	const name =
		typeof ratio === 'string' && Object.hasOwn(ratios, ratio)
			? (ratio as keyof typeof ratios)
			: zine
				? 'portrait'
				: 'landscape';
	return {
		name,
		ratio: ratios[name],
		background: options.paper === 'clear' ? 'transparent' : color(options.paper, '#fcf7ed')
	};
}
// Covers stand alone. An odd legacy book can have a single unpaired interior page.
export function spread(sheets: string[], index: number) {
	const last = sheets.length - 1;
	if (index === 0 || index === last) return [sheets[index]];
	const first = index % 2 ? index : index - 1;
	return sheets.slice(first, Math.min(first + 2, last));
}

export function readScene(options: Record<string, unknown>, zine = false): Scene {
	const sheets = Array.isArray(options.sheets)
		? [...new Set(options.sheets.slice(0, maxSheets).filter(key))]
		: [];
	if (!sheets.length) {
		sheets.push('cover');
		// Only uninitialized books get starter pages. Never pad saved single-page scenes.
		if (zine && options.sheets === undefined && options.pieces === undefined)
			sheets.push('left', 'right', 'back');
	}
	const pieces: Piece[] = [];
	const seen = new Set<string>();
	const slots = new Set<number>();
	for (const row of Array.isArray(options.pieces) ? options.pieces.slice(0, maxPieces) : []) {
		if (
			!row ||
			typeof row !== 'object' ||
			!key(row.key) ||
			seen.has(row.key) ||
			!sheets.includes(row.sheet)
		)
			continue;
		const media = row.kind === 'type' || row.kind === 'photo';
		if (!media && !(forms as readonly unknown[]).includes(row.kind)) continue;
		const slot = media ? number(row.slot, -1, 9999, -1) : -1;
		if (media && (slot < 0 || slots.has(slot) || row.slot !== slot)) continue;
		seen.add(row.key);
		slots.add(slot);
		const sticker = row.kind === 'photo' ? pin(row.sticker) : undefined;
		pieces.push({
			...(sticker && { sticker }),
			key: row.key,
			sheet: row.sheet,
			kind: row.kind,
			slot,
			x: number(row.x, 0, 1000, 500),
			y: number(row.y, 0, 1000, 500),
			width: number(row.width, 60, 1800, 390),
			angle: number(row.angle, -360, 360, 0),
			locked: row.locked === true,
			color: color(row.color, '#27272a'),
			face: faces.includes(row.face) ? row.face : 'Poster',
			href: typeof row.href === 'string' ? row.href.slice(0, 2000) : ''
		});
	}
	return { sheets, pieces };
}
export function create(kind: Kind, sheet: string, slot = -1): Piece {
	return {
		key: crypto.randomUUID(),
		sheet,
		slot,
		kind,
		x: 500,
		y: 500,
		width: kind === 'photo' ? 520 : kind === 'type' ? 600 : 285,
		angle: 0,
		locked: false,
		face: 'Poster',
		color: kind === 'type' ? '#27272a' : '#fe7957',
		href: ''
	};
}
export function remove(scene: Scene, doomed: Piece[]) {
	const slots = doomed.map((p) => p.slot).filter((i) => i >= 0);
	const pieces = scene.pieces
		.filter((p) => !doomed.includes(p))
		.map((p) => ({ ...p, slot: p.slot - slots.filter((i) => i < p.slot).length }));
	return { pieces, slots };
}
export function snap(value: number, targets: number[], distance: number) {
	let guide: number | undefined;
	for (const target of targets) {
		const delta = Math.abs(target - value);
		if (delta < distance) {
			distance = delta;
			guide = target;
		}
	}
	return { position: clamp(guide ?? value, 0, 1000), guide };
}
export function turn(angle: number) {
	return Math.round((((angle % 360) + 540) % 360) - 180);
}
export function place(p: Piece) {
	return `left:${p.x / 10}%;top:${p.y / 10}%;width:${p.width / 10}%;transform:translate(-50%,-50%) rotate(${p.angle}deg)`;
}
