import { user } from '#lib/atproto/index.ts';
import type { CardDefinition } from '../../types';

export const LivestreamCardDefitition = {
	type: 'latestLivestream',
	createNew: (card) => {
		card.w = 4;
		card.h = 4;
		card.mobileH = 8;
		card.mobileW = 8;

		card.cardType = 'latestLivestream';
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
