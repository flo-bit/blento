import { isCanonicalResourceUri, isCid } from '@atcute/lexicons/syntax';

export const ITEM = 'blue.moji.collection.item';
export type Rendition = { cid: string; mimeType: 'image/png' | 'image/webp' };
/** How a pin stores the original's rendition. Never `{ cid, mimeType }`: a PDS reads that exact
 * shape as a legacy blob ref and refuses the record ("Legacy blobs are not allowed"). The blob
 * belongs to the artist's repository, not the page's, so it isn't a blob ref of this record. */
export type PinRendition = { cid: string; mime: Rendition['mimeType'] };
/** A verified original's artwork URL and the material its creator chose (Matte when unset). */
export type PinArt = {
	src: string;
	material: import('@atmo-dev/kit/stickers-data').StickerMaterial;
};
export type Pin = { uri: string; cid: string; name: string; alt: string; rendition: PinRendition };
const obj = (v: unknown): Record<string, unknown> =>
	v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
export const cid = (value: unknown): value is string => typeof value === 'string' && isCid(value);
export function who(uri: unknown, collection: string) {
	if (typeof uri !== 'string' || !isCanonicalResourceUri(uri)) return;
	const [, , did, nsid, rkey] = uri.split('/');
	if (nsid === collection && did.startsWith('did:') && rkey) return { did, rkey };
}
export function rendition(v: unknown): Rendition | undefined {
	const { cid: id, mimeType } = obj(v);
	if (cid(id) && (mimeType === 'image/png' || mimeType === 'image/webp'))
		return { cid: id, mimeType };
}
/** Reads either shape: `{ cid, mimeType }` comes from Kit's picker and pages saved before. */
function pinRendition(v: unknown): PinRendition | undefined {
	const value = obj(v);
	const ref = rendition({ cid: value.cid, mimeType: value.mime ?? value.mimeType });
	if (ref) return { cid: ref.cid, mime: ref.mimeType };
}
export function pin(value: unknown): Pin | undefined {
	const { uri, cid: id, name, alt, rendition: image } = obj(value);
	const ref = pinRendition(image);
	if (
		typeof uri === 'string' &&
		who(uri, ITEM) &&
		cid(id) &&
		ref &&
		typeof name === 'string' &&
		typeof alt === 'string'
	)
		return { uri, cid: id, name: name.slice(0, 160), alt: alt.slice(0, 500), rendition: ref };
}
const legacyShape = (v: unknown) => {
	const keys = Object.keys(obj(v));
	return keys.length === 2 && keys.includes('cid') && keys.includes('mimeType');
};
/**
 * A page record with pins in the old `{ cid, mimeType }` shape rewritten, as a copy; otherwise
 * the record itself. Page stickers, sticker sheets and Collage/Zine pieces, at any depth. Only
 * the rendition's key changes. Drafts and pages from before the fix can still hold the old shape.
 */
export function upgradePins<T>(record: T): T {
	const copy = structuredClone(record);
	let changed = false;
	const check = (value: unknown) => {
		const holder = obj(value);
		const next = legacyShape(holder.rendition) && pinRendition(holder.rendition);
		if (!next) return;
		holder.rendition = next;
		changed = true;
	};
	const walk = (list: unknown) => {
		if (!Array.isArray(list)) return;
		for (const node of list) {
			const style = obj(obj(node).style);
			check(obj(style.sticker).ref);
			const block = obj(style.block);
			if (Array.isArray(block.pins)) block.pins.forEach(check);
			if (Array.isArray(block.pieces)) for (const piece of block.pieces) check(obj(piece).sticker);
			walk(obj(node).children);
		}
	};
	walk(obj(copy).sections);
	return changed ? copy : record;
}
