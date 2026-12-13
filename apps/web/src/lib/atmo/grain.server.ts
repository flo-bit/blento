import { isCid, isRecordKey } from '@atcute/lexicons/syntax';
import { resolveSource, type ResolveContext } from '@blento/sources';
import { getCDNImageBlobUrl } from '#lib/atproto/methods.ts';
import { galleryCollection, grainAddress, type GrainGallery } from '#lib/page/cards/grain/grain.ts';

const object = (input: unknown): Record<string, unknown> =>
	input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
const text = (input: unknown) => (typeof input === 'string' ? input.trim().slice(0, 1000) : '');
const record = (uri: string, ctx: ResolveContext) =>
	resolveSource({ $type: 'page.atmo.content#recordRef', uri }, ctx);
const list = (repo: string, collection: string, ctx: ResolveContext) =>
	resolveSource({ $type: 'page.atmo.source#repoRecords', repo, collection, limit: 100 }, ctx);

export async function ownGalleries(ctx: ResolveContext) {
	const result = await list(ctx.ownerDid, galleryCollection, ctx);
	if (result.status === 'unavailable') throw new Error('Could not load galleries.');
	return result.data.records.flatMap(({ uri, value, rkey }) => {
		const address = grainAddress(uri);
		if (
			!address ||
			!uri.startsWith(`at://${ctx.ownerDid}/`) ||
			object(value).$type !== galleryCollection
		)
			return [];
		return [{ ...address, name: text(object(value).title) || rkey }];
	});
}

// Keep the same context for the entire render: reads share its request budget, cache and recorder.
// A gallery can only display its own repository's explicit photo references, never a repository feed.
export async function loadGrain(
	uri: string,
	ctx: ResolveContext
): Promise<GrainGallery | undefined> {
	const address = grainAddress(uri);
	if (!address) return;
	const gallery = await record(address.galleryUri, ctx);
	if (gallery.status !== 'ok' || object(gallery.data.value).$type !== galleryCollection) return;
	const { repo, rkey } = gallery.data;
	if (rkey !== address.galleryUri.split('/').at(-1)) return;
	const items = await list(repo, 'social.grain.gallery.item', ctx);
	if (items.status === 'unavailable') return;
	let partial = !!items.cursor || items.status === 'partial';
	const prefix = `at://${repo}/social.grain.photo/`;
	const matches = items.data.records
		.flatMap(({ value }) => {
			const { $type, gallery: parent, item, position } = object(value);
			if (parent !== gallery.data.uri) return [];
			if (
				$type !== 'social.grain.gallery.item' ||
				typeof item !== 'string' ||
				!item.startsWith(prefix) ||
				!isRecordKey(item.slice(prefix.length))
			) {
				partial = true;
				return [];
			}
			return [
				{
					uri: item,
					position: typeof position === 'number' && Number.isSafeInteger(position) ? position : 0
				}
			];
		})
		.sort((a, b) => a.position - b.position);
	const photos = await Promise.all(
		matches.slice(0, 12).map(async (match) => {
			const entry = await record(match.uri, ctx);
			if (entry.status !== 'ok' || entry.data.uri !== match.uri) return;
			const { $type, photo, alt, aspectRatio } = object(entry.data.value);
			const blob = object(photo);
			const cid = object(blob.ref).$link;
			if (
				$type !== 'social.grain.photo' ||
				blob.$type !== 'blob' ||
				typeof cid !== 'string' ||
				!isCid(cid)
			)
				return;
			const src = getCDNImageBlobUrl({ did: repo, blob: { $type: 'blob', ref: { $link: cid } } });
			if (!src) return;
			const { width, height } = object(aspectRatio);
			const ratio =
				typeof width === 'number' && width > 0 && typeof height === 'number' && height > 0
					? width / height
					: 1;
			return { src, alt: text(alt), ratio: ratio >= 0.1 && ratio <= 10 ? ratio : 1 };
		})
	);
	const supported = photos.filter((photo) => !!photo);
	return {
		title: text(object(gallery.data.value).title),
		photos: supported,
		partial: partial || supported.length < matches.length
	};
}
