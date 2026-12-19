import type { CardDefinition } from '../../types';

// Settings and sizes only: drawn by `page/cards/pinned-post/PinnedPostView.svelte`.
export const PinnedBlueskyPostCardDefinition = {
	type: 'pinnedPost',
	createNew: (card) => {
		card.cardType = 'pinnedPost';
		card.w = 4;
		card.mobileW = 8;
		card.h = 4;
		card.mobileH = 8;
	},
	minW: 4,
	name: 'Pinned Bluesky Post',
	canHaveLabel: true,
	keywords: ['bsky', 'atproto', 'pin', 'pinned'],
	groups: ['Social']
} as CardDefinition & { type: 'pinnedPost' };
