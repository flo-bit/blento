import { isCanonicalResourceUri, isCid } from '@atcute/lexicons/syntax';

export const ITEM = 'blue.moji.collection.item';
export type Rendition = { cid: string; mimeType: 'image/png' | 'image/webp' };
export type Pin = { uri: string; cid: string; name: string; alt: string; rendition: Rendition };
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
export function pin(value: unknown): Pin | undefined {
	const { uri, cid: id, name, alt, rendition: image } = obj(value);
	const ref = rendition(image);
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
