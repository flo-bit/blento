import type { PageNode } from '@atmo-dev/kit/page';
import { pin, type Pin } from './sticker-pin.ts';
import type { Leaf } from './types.ts';

// A decoration is an ordinary top-level image or original-artwork link. It's
// not a content section and never participates in Grid placement or recipes.
export const STICKER = 'page-sticker';
export const isSticker = (node: { preset?: unknown }) => node.preset === STICKER;
export type Point = { x: number; y: number };
export type Rect = { left: number; top: number; width: number; height: number };
export type StickerTarget = Rect & { id: string; card: boolean; photo?: boolean };

// Only stationary tiles have an unambiguous on-page location. A scrolling strip
// (including a carousel) can put its artwork outside the visible viewport.
const tiles =
	':is([data-layout="Grid"],[data-layout="Justified"],[data-layout="Masonry"]) > [data-media-id]';
export const stickerSubjects = `[data-sticker-card],[data-section],${tiles}`;
// Use the media track, not the editor's extra action and adjustment rows.
export const stickerPaper = '[data-sticker-anchor],[data-story],.media > .track[data-layout]';
export function measureSubjects(root: HTMLElement, bounds: DOMRect, ids?: string[]) {
	const scale = bounds.width / root.offsetWidth;
	const targets: StickerTarget[] = [];
	if (!scale) return targets;
	// Section ids, card flip ids and media ids are the same in Preview and SSR.
	const elements = ids
		? [...new Set(ids)].map((id) => {
				const key = CSS.escape(id);
				return root.querySelector<HTMLElement>(
					`${tiles}[data-media-id="${key}"], [data-flip-id="${key}"], [id="${key}"]`
				);
			})
		: root.querySelectorAll<HTMLElement>(stickerSubjects);
	for (const el of elements) {
		if (!el) continue;
		const id =
			el.dataset.stickerCard ??
			el.dataset.section ??
			el.dataset.mediaId ??
			el.dataset.flipId ??
			el.id;
		if (!id || id.length > 64) continue;
		const r = (el.querySelector(stickerPaper) ?? el).getBoundingClientRect();
		if (!r.width || !r.height) continue;
		targets.push({
			id,
			card: !!(el.dataset.stickerCard || el.dataset.mediaId),
			photo: !!el.dataset.mediaId,
			left: (r.left - bounds.left) / scale,
			top: (r.top - bounds.top) / scale,
			width: r.width / scale,
			height: r.height / scale
		});
	}
	// Prefer the smaller paper when its center or edge also belongs to the section.
	return targets.sort((a, b) => Number(b.card) - Number(a.card));
}

export type Pose = Point & {
	size: number;
	angle: number;
	behind?: boolean;
	anchor?: Point & { id: string };
};
export type Sticker = { wide?: Pose; default?: Pose; ref?: Pin };
export type PlacedSticker = Sticker & { leaf: Leaf };
export type Device = 'default' | 'wide';
export const clamp = (n: number, min: number, max: number) =>
	Math.round(Math.max(min, Math.min(n, max)));
const int = (v: unknown, min: number, max: number, fallback: number) =>
	typeof v === 'number' && Number.isInteger(v) ? clamp(v, min, max) : fallback;
const obj = (v: unknown): Record<string, unknown> =>
	v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
function pose(input: unknown): Pose | undefined {
	const v = obj(input);
	if (!Number.isInteger(v.x) || !Number.isInteger(v.y)) return;
	const a = obj(v.anchor);
	return {
		x: int(v.x, 0, 1000, 500),
		y: int(v.y, 0, 1000000, 120),
		size: int(v.size, 32, 480, 100),
		angle: int(v.angle, -180, 180, 0),
		...(v.behind === true && { behind: true }),
		...(typeof a.id === 'string' &&
			a.id.length &&
			a.id.length <= 64 && {
				anchor: { id: a.id, x: int(a.x, -2000, 3000, 500), y: int(a.y, -2000, 3000, 500) }
			})
	};
}
export function readSticker(node: PageNode): Sticker | undefined {
	if (!isSticker(node)) return;
	const raw = obj(obj(node.style).sticker);
	const wide = pose(raw.wide),
		phone = pose(raw.default);
	if (!wide && !phone) return;
	const ref = pin(raw.ref);
	if (
		raw.ref !== undefined &&
		(!ref || node.content?.$type !== 'page.atmo.content#link' || node.content.uri !== ref.uri)
	)
		return;
	if (
		!ref &&
		node.content?.$type !== 'page.atmo.content#image' &&
		node.presentation?.$type !== 'page.atmo.presentation#image'
	)
		return;
	return { ...(wide && { wide }), ...(phone && { default: phone }), ...(ref && { ref }) };
}
export function stickerViews(nodes: readonly PageNode[], leafOf: (node: PageNode) => Leaf | null) {
	return nodes.flatMap((node): PlacedSticker[] => {
		const data = readSticker(node);
		if (!data) return [];
		const leaf = leafOf(node);
		return leaf ? [{ ...data, leaf }] : [];
	});
}
// Adapt the first arrangement until the other gets its own explicit edit.
export function forDevice(sticker: Sticker, device: Device): Pose {
	const stored = sticker[device];
	if (stored) return stored;
	const other = (sticker.wide ?? sticker.default)!;
	return { ...other, size: clamp(other.size * (device === 'wide' ? 1.4 : 0.72), 32, 480) };
}
// x is in thousandths of page width, y in CSS pixels from the top (not
// percent of a continually growing document). A pin stores coordinates
// relative to its target, with the original page point as a fallback.
export function position(p: Pose, page: Rect, target?: Rect): Point {
	const a = p.anchor;
	return {
		x: clamp(
			a && target ? target.left + (a.x * target.width) / 1000 : (page.width * p.x) / 1000,
			14,
			page.width - 14
		),
		y: clamp(a && target ? target.top + (a.y * target.height) / 1000 : p.y, 14, page.height - 14)
	};
}
export function place(p: Pose, point: Point, page: Rect, target?: Rect & { id: string }): Pose {
	const x = clamp(point.x, 14, page.width - 14),
		y = clamp(point.y, 14, page.height - 14);
	const next = { ...p, x: clamp((x * 1000) / page.width, 0, 1000), y };
	delete next.anchor;
	if (target && target.width && target.height)
		next.anchor = {
			id: target.id,
			x: clamp(((x - target.left) * 1000) / target.width, -2000, 3000),
			y: clamp(((y - target.top) * 1000) / target.height, -2000, 3000)
		};
	return next;
}
