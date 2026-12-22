import type { Leaf } from '#lib/page/types.ts';
import type { PageViewHost } from '#lib/page/context.ts';
import { hasChannelPoster } from '#lib/page/youtube-channel.ts';
import { upcomingFeed } from '#lib/page/feed-events.ts';
import { toFitPosts } from '#lib/page/cards/fit/adapt.ts';
import { album } from './grain.ts';
import { photo, type Photo } from './media.ts';
import { postPhotos } from './post-photos.ts';

export type MediaItem = {
	id: string;
	parent: string;
	leaf?: Leaf;
	picture?: Photo;
	message?: string;
	href?: string;
	label?: string;
	group?: string;
	event?: boolean;
};

/** Zero lets Layout measure an uncropped photo. Fixed frames override these proportions. */
export function mediaRatio({ picture, leaf, event }: MediaItem) {
	if (picture) return picture.ratio;
	const kind = leaf?.item.cardType;
	if (kind === 'video' || kind === 'youtubeVideo' || kind === 'latestLivestream') return 16 / 9;
	if (event || kind === 'event') return 3 / 4;
	if (kind === 'link' && leaf?.item.cardData?.image) return 4 / 3;
	if (leaf?.body.kind === 'list') {
		const entry = leaf.body.entries[0];
		if (entry?.kind === 'link' && entry.image) return hasChannelPoster(entry) ? 16 / 9 : 4 / 3;
	}
	return 1;
}

/** A view projection only. Never put a projected entry in the document or address it as a node. */
export function mediaItems(
	leaf: Leaf,
	host: PageViewHost,
	kind: string,
	now?: number
): MediaItem[] {
	const { id: parent, body } = leaf;
	const original = { id: parent, parent, leaf };
	if (kind !== 'gallery' && kind !== 'carousel') return [original];
	const grain = album(leaf, host);
	const gallery = kind === 'gallery';
	if (grain || (body.kind === 'list' && ((gallery && body.galleryPhotos) || body.photoLimit))) {
		const pictures = grain
			? grain.photos
			: body.kind === 'list'
				? postPhotos(toFitPosts(body.entries)).slice(0, body.photoLimit)
				: [];
		const group = grain?.title ?? 'Photos';
		if (!pictures.length)
			return [
				{
					...original,
					group,
					href: grain?.href,
					label: grain?.label,
					message: grain?.message || 'No photos yet.'
				}
			];
		return pictures.map((picture, i) => ({
			id: grain ? picture.id : JSON.stringify([parent, i]),
			parent,
			picture,
			group,
			href: grain?.href,
			message: !i ? grain?.message : undefined
		}));
	}
	if (body.kind === 'list') {
		const entries =
			body.events && now !== undefined
				? upcomingFeed(body.entries, body.events, now)
				: body.entries;
		if (!entries.length) return [{ ...original, group: 'Items' }];
		return entries.map((entry, i) => ({
			id: JSON.stringify([parent, i]),
			parent,
			group: 'Items',
			event: !!body.events,
			leaf: {
				...leaf,
				// BaseCard uses the item id as a DOM anchor. Keep the parent anchor only once.
				item: i ? { ...leaf.item, id: `slide:${parent}:${i}` } : leaf.item,
				body: { kind: 'list', entries: [entry], view: 'featured', writing: body.writing }
			}
		}));
	}
	if (gallery && body.kind === 'fallback')
		return [{ ...original, group: body.title, message: body.description || body.title }];
	return [
		{
			...original,
			// Drawings also render an image body, but keep their editable, uncropped card.
			picture: gallery && leaf.item.cardType === 'image' ? photo(leaf, host) : undefined
		}
	];
}
