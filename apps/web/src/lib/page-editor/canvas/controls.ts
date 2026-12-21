import type { CoreCardType } from '@atmo-dev/kit/page-editor/core';
import { CardDefinitionsByType } from '#lib/cards/index.ts';
import NewDrawing from '../ui/NewDrawing.svelte';
import SourceSettings from '#lib/cards/_settings/SourceSettings.svelte';
import { SOCIAL_PRESET } from '../../page/social.ts';
import { elementOf } from '../registry.ts';

// A click on the content itself opens only that field. Other sources get a
// small hover action so the rest of the card is still a drag/selection target.
const targets: Record<string, string> = {
	clock: 'Change timezone',
	countdown: 'Choose a date',
	mapLocation: 'Edit location',
	vcard: 'Edit contact'
};

export function controlsFor(type: CoreCardType | undefined, grid: boolean, touch = false) {
	const kind = type?.cardType ?? '';
	const definition = CardDefinitionsByType[kind];
	const color = !!type && definition?.allowSetColor !== false;
	const hasCaption = grid || ['clock', 'countdown', 'image'].includes(kind);
	const label = hasCaption && !!definition?.canHaveLabel && type?.level !== 'cell';
	const editable = type?.level === 'content';
	const component = editable && definition?.settingsComponent;
	const text = editable && (kind === 'section' || kind === 'text');
	const social = type?.type === SOCIAL_PRESET;
	const link = editable && (kind === 'link' || kind === 'button');
	const image = editable && kind === 'image';
	const fluid = editable && kind === 'fluid-text';
	const target = component ? targets[kind] : undefined;
	const generic = editable && !(text || social || link || image || fluid || target);
	const source =
		generic &&
		// Streamplace's URL only changes the fallback. The actual source is always the owner.
		kind !== 'latestLivestream' &&
		(kind === 'pinnedPost' ||
			kind === 'forMyActivity' ||
			kind === 'forMyWeek' ||
			component === SourceSettings ||
			!!definition?.onUrlHandler ||
			['rssFeed', 'gif', 'blueskyMedia', 'githubContributors', 'margin', 'statusphere'].includes(
				kind
			));
	const replace =
		generic &&
		!source &&
		!component &&
		(kind === 'draw' ? NewDrawing : definition?.creationModalComponent);
	// These have a dedicated settings path rather than a URL editor.
	const setup = generic && ['friends', 'webtile', 'latestLivestream'].includes(kind);
	const extra = generic && !!component && (!source || kind === 'rssFeed');
	const sizes = grid && touch && type?.size?.resizable !== false;
	return {
		kind,
		text,
		social,
		link,
		image,
		fluid,
		target,
		source,
		replace,
		setup,
		label,
		color,
		extra,
		settings: !!(
			sizes ||
			text ||
			social ||
			image ||
			fluid ||
			color ||
			extra ||
			!editable ||
			(grid && type.type === 'link') ||
			// Cards without appearance fields still need the keyboard and touch transfer menu.
			elementOf(kind)
		)
	};
}
