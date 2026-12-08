import ListenBrainzNowPlayingCard from './ListenBrainzNowPlayingCard.svelte';
import CreateListenBrainzCardModal from '../CreateListenBrainzCardModal.svelte';
import type { CardDefinition } from '../../../types';

export const ListenBrainzNowPlayingCardDefinition = {
	type: 'listenbrainzNowPlaying',
	contentComponent: ListenBrainzNowPlayingCard,
	creationModalComponent: CreateListenBrainzCardModal,
	createNew: (card) => {
		card.w = 2;
		card.mobileW = 4;
		card.h = 2;
		card.mobileH = 3;
	},
	// No loadData: what is playing changes by the minute, so the card asks in the browser and the
	// page's HTML has none of it (planning/page-cache.md §7.4).
	migrate: (item) => {
		if (!item.cardData.username && item.cardData.listenbrainzUsername) {
			item.cardData.username = item.cardData.listenbrainzUsername;
			delete item.cardData.listenbrainzUsername;
		}
	},
	urlHandlerPriority: 5,
	minW: 2,
	minH: 2,
	canHaveLabel: true,
	name: 'ListenBrainz Now Playing',
	keywords: ['music', 'scrobble', 'now playing', 'listening', 'listenbrainz', 'brainz'],
	groups: ['Media'],
	icon: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 0 1-.99-3.467l2.31-.66A2.25 2.25 0 0 0 9 15.553Z" /></svg>`
} as CardDefinition & { type: 'listenbrainzNowPlaying' };
