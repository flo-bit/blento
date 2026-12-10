import type { CardDefinition } from '../../types';
import BigSocialCard from './BigSocialCard.svelte';
import CreateBigSocialCardModal from './CreateBigSocialCardModal.svelte';
import SourceSettings from '../../_settings/SourceSettings.svelte';

export const BigSocialCardDefinition = {
	type: 'bigsocial',
	contentComponent: BigSocialCard,
	creationModalComponent: CreateBigSocialCardModal,
	settingsComponent: SourceSettings,
	source: {
		label: 'Profile URL',
		placeholder: 'instagram.com/you',
		errorMessage: "Couldn't detect that platform"
	},

	createNew: (card) => {
		card.cardType = 'bigsocial';
		card.cardData = {
			href: '',
			platform: ''
		};
		card.w = 2;
		card.h = 2;
		card.mobileW = 4;
		card.mobileH = 4;
	},

	canChange: (item) => {
		const href = item.cardData?.href;
		if (!href) return false;
		return Boolean(detectPlatform(href));
	},
	change: (item) => {
		const href = item.cardData?.href;
		const platform = href ? detectPlatform(href) : null;
		if (!href || !platform) return item;
		item.cardData = {
			...item.cardData,
			platform,
			color: platformsData[platform].hex
		};
		return item;
	},
	name: 'Social Icon',
	allowSetColor: true,
	defaultColor: 'base',
	minW: 2,
	minH: 2,
	onUrlHandler: (url, item) => {
		const platform = detectPlatform(url);
		if (!platform) return null;

		item.cardData.platform = platform;
		item.cardData.color = platformsData[platform].hex;
		item.cardData.href = url;

		return item;
	},
	urlHandlerPriority: 1,
	canHaveLabel: true,

	keywords: [
		'twitter',
		'instagram',
		'tiktok',
		'youtube',
		'github',
		'discord',
		'linkedin',
		'mastodon',
		'kickstarter'
	],
	groups: ['Social'],
	icon: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z" /></svg>`
} as CardDefinition & { type: 'bigsocial' };

import { detectPlatform, platformsData } from '#lib/page/platforms.ts';
export { detectPlatform, platformPatterns, platformsData } from '#lib/page/platforms.ts';
