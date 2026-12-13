import type { Leaf } from '#lib/page/types.ts';
import type { PageViewHost } from '#lib/page/context.ts';
import { grainAddress, grainMessage, type GrainGallery } from '#lib/page/cards/grain/grain.ts';
import { photo, type Photo } from './media.ts';

// A linked album is one editable, movable node. Only the view expands it into photos.
export function album(leaf: Leaf, host: PageViewHost) {
	if (leaf.item.cardType !== 'grain-gallery') return;
	const uri = leaf.item.cardData.galleryUri;
	const address = grainAddress(uri);
	const gallery = address
		? (host.loaded?.('grain-gallery', uri) as GrainGallery | undefined)
		: undefined;
	const base = photo(leaf, host);
	const photos: Photo[] = (gallery?.photos ?? []).map((image, i) => ({
		...base,
		...image,
		id: JSON.stringify([leaf.id, uri, i]),
		href: address?.href,
		caption: i ? '' : base.caption
	}));
	return {
		photos,
		href: address?.href,
		message: grainMessage(gallery, leaf.item.cardData.guestPreview === true),
		cover: { ...(photos[0] ?? base), id: leaf.id, href: undefined },
		title: gallery?.title || 'Grain',
		label: base.caption
	};
}
