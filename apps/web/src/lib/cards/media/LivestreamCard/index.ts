import { user, listRecords, getCDNImageBlobUrl } from '#lib/atproto/index.ts';
import type { CardDefinition } from '../../types';
import LivestreamCard from './LivestreamCard.svelte';
import LivestreamEmbedCard from './LivestreamEmbedCard.svelte';

export type LatestLivestream = {
	createdAt: string;
	title: string;
	thumb?: string;
	href: string;
};

/**
 * Whether `did` is live on stream.place now: its last segment started within five minutes.
 * Minute-level data, asked in the browser only (planning/page-cache.md §7.4). Undefined when
 * stream.place does not answer.
 */
export async function isLive(did: string): Promise<boolean | undefined> {
	try {
		const response = await fetch(
			'https://stream.place/xrpc/place.stream.live.getSegments?userDID=' + encodeURIComponent(did)
		);
		if (!response.ok) return undefined;
		const segments = await response.json();
		const start = Date.parse(segments?.segments?.[0]?.record?.startTime);
		if (Number.isNaN(start)) return false;
		return Date.now() - start <= 5 * 60 * 1000;
	} catch {
		return undefined;
	}
}

export const LivestreamCardDefitition = {
	type: 'latestLivestream',
	contentComponent: LivestreamCard,
	createNew: (card) => {
		card.w = 4;
		card.h = 4;
		card.mobileH = 8;
		card.mobileW = 8;

		card.cardType = 'latestLivestream';
	},
	loadData: async (items, { did }) => {
		const records = await listRecords({ did, collection: 'place.stream.livestream', limit: 3 });

		let latestLivestream: LatestLivestream | undefined;

		if (records?.length) {
			const latest = JSON.parse(JSON.stringify(records?.[0]));

			latestLivestream = {
				createdAt: latest.value.createdAt,
				title: latest.value?.title as string,
				thumb: latest.value?.thumb?.ref?.$link
					? getCDNImageBlobUrl({ blob: latest.value.thumb, did })
					: undefined,
				href: latest.value?.canonicalUrl || latest.value.url
			};
		}

		return latestLivestream;
	},

	onUrlHandler: (url, item) => {
		if (url === 'https://stream.place/' + user.profile?.handle) {
			item.w = 4;
			item.h = 4;
			item.mobileH = 8;
			item.mobileW = 8;
			item.cardData.href = 'https://stream.place/' + user.profile?.handle;
			return item;
		}
	},

	canChange: (item) => item.cardData.href === 'https://stream.place/' + user.profile?.handle,

	urlHandlerPriority: 5,

	name: 'Latest Livestream',
	keywords: ['stream', 'stream.place', 'streamplace', 'live', 'broadcast', 'video'],
	groups: ['Media'],
	icon: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z" /></svg>`
} as CardDefinition & { type: 'latestLivestream' };

export const LivestreamEmbedCardDefitition = {
	type: 'livestreamEmbed',
	contentComponent: LivestreamEmbedCard,
	createNew: (card) => {
		card.w = 4;
		card.h = 2;
		card.mobileW = 8;
		card.mobileH = 4;

		card.cardData = {
			href: 'https://stream.place/' + user.profile?.handle,
			embed: 'https://stream.place/embed/' + user.profile?.handle
		};
	}
	// canChange: (item) => item.cardData.href === 'https://stream.place/' + client.profile?.handle,

	// change: (item) => {
	// 	item.cardData.embed = 'https://stream.place/embed/' + client.profile?.handle;
	// },
} as CardDefinition & { type: 'livestreamEmbed' };
