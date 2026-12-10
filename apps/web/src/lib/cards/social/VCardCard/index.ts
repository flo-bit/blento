import { user } from '#lib/atproto/auth.svelte.ts';
import type { CardDefinition } from '../../types';
import VCardCard from './VCardCard.svelte';
import VCardCardSettings from './VCardCardSettings.svelte';

export * from '#lib/page/cards/vcard/vcard.ts';
import { emptyVCardFields, generateVCard } from '#lib/page/cards/vcard/vcard.ts';

export const VCardCardDefinition = {
	type: 'vcard',
	contentComponent: VCardCard,
	settingsComponent: VCardCardSettings,

	createNew: (card) => {
		card.w = 2;
		card.h = 2;
		card.mobileW = 4;
		card.mobileH = 4;
		const displayName = user.profile?.displayName || user.profile?.handle || '';
		card.cardData.vcard = generateVCard({
			...emptyVCardFields,
			lastName: displayName
		});
		card.cardData.displayName = displayName;
	},

	allowSetColor: true,
	name: 'vCard',
	keywords: ['contact', 'phone', 'email', 'address', 'business card'],
	groups: ['Social'],
	icon: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Zm6-10.125a1.875 1.875 0 1 1-3.75 0 1.875 1.875 0 0 1 3.75 0Zm1.294 6.336a6.721 6.721 0 0 1-3.17.789 6.721 6.721 0 0 1-3.168-.789 3.376 3.376 0 0 1 6.338 0Z" /></svg>`
} as CardDefinition & { type: 'vcard' };
