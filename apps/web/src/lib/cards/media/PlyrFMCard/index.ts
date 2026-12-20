import { toUri } from '@atmo-dev/kit/page';
import { parsePlyrLink } from '@atmo-dev/kit/plyr-data';
import type { CardDefinition } from '../../types';
import CreatePlyrFMCardModal from './CreatePlyrFMCardModal.svelte';

const musicIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V4.125A2.25 2.25 0 0 0 17.378 1.9l-7.056 2.018A2.25 2.25 0 0 0 8.69 6.08v7.353m0 0v2.929a2.25 2.25 0 0 1-1.244 2.013L6.07 19.21a1.803 1.803 0 1 1-1.758-3.14l1.88-1.003A2.25 2.25 0 0 0 7.378 13.1v-.065Z" /></svg>`;

// ── Track card (existing) ────────────────────────────────────────────

const trackType = 'plyr-fm';

export const PlyrFMCardDefinition = {
	type: trackType,
	creationModalComponent: CreatePlyrFMCardModal,
	createNew: (item) => {
		item.cardType = trackType;
		item.cardData = {};
		item.w = 4;
		item.mobileW = 8;
		item.h = 2;
		item.mobileH = 4;
	},

	onUrlHandler: (url, item) => {
		const embedUrl = toPlyrFMTrackEmbedUrl(url);
		if (!embedUrl) return null;

		item.cardData.href = embedUrl;

		item.w = 4;
		item.mobileW = 8;
		item.h = 2;
		item.mobileH = 4;

		return item;
	},

	urlHandlerPriority: 2,

	name: 'Plyr.fm Song',
	canResize: true,
	minW: 2,
	minH: 2,

	keywords: ['music', 'song', 'plyr', 'plyrfm', 'audio', 'track'],
	groups: ['Media'],
	icon: musicIcon
} as CardDefinition & { type: typeof trackType };

// ── Collection card (playlists + albums) ─────────────────────────────

const collectionType = 'plyr-fm-collection';

export const PlyrFMCollectionCardDefinition = {
	type: collectionType,
	creationModalComponent: CreatePlyrFMCardModal,
	createNew: (item) => {
		item.cardType = collectionType;
		item.cardData = {};
		item.w = 4;
		item.mobileW = 8;
		item.h = 5;
		item.mobileH = 10;
	},

	onUrlHandler: (url, item) => {
		const embedUrl = toPlyrFMCollectionEmbedUrl(url);
		if (!embedUrl) return null;

		item.cardData.href = embedUrl;

		item.w = 4;
		item.mobileW = 8;
		item.h = 5;
		item.mobileH = 10;

		return item;
	},

	// higher priority so collection URLs are matched before the track handler
	urlHandlerPriority: 3,

	name: 'Plyr.fm Playlist / Album',
	canResize: true,
	minW: 2,
	minH: 3,

	keywords: ['music', 'playlist', 'album', 'plyr', 'plyrfm', 'collection'],
	groups: ['Media'],
	icon: musicIcon
} as CardDefinition & { type: typeof collectionType };

// ── URL matching ─────────────────────────────────────────────────────

// Use the player's parser for public and embed URLs, including legacy track IDs and albums.
function plyrLink(input: string | undefined) {
	const url = toUri(input);
	if (!url || !/^https:\/\/plyr\.fm\//i.test(url) || url.includes('\\')) return null;
	return parsePlyrLink(url);
}

export function toPlyrFMTrackEmbedUrl(url: string | undefined): string | null {
	const link = plyrLink(url);
	return link?.kind === 'track' ? (link.embed ?? null) : null;
}

export function toPlyrFMCollectionEmbedUrl(url: string | undefined): string | null {
	const link = plyrLink(url);
	return link?.kind === 'album' || link?.kind === 'playlist' ? (link.embed ?? null) : null;
}

export function toPlyrFMEmbedUrl(url: string | undefined): string | null {
	return plyrLink(url)?.embed ?? null;
}
