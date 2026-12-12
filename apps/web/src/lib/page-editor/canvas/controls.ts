import type { CoreCardType } from '@atmo-dev/kit/page-editor/core';
import { CardDefinitionsByType } from '#lib/cards/index.ts';
import SourceSettings from '#lib/cards/_settings/SourceSettings.svelte';

// Primary edits live on the selected card. Only keep secondary controls in the sheet.
export function controlsFor(type: CoreCardType | undefined, grid: boolean) {
	const kind = type?.cardType ?? '';
	const definition = CardDefinitionsByType[kind];
	const surface = grid || ['clock', 'countdown', 'image'].includes(kind);
	const color = surface && !!type && definition?.allowSetColor !== false;
	const label = surface && !!definition?.canHaveLabel && type?.level !== 'cell';
	const editable = type?.level === 'content';
	const component = editable && definition?.settingsComponent;
	const text = editable && (kind === 'section' || kind === 'text');
	const social = editable && kind === 'bigsocial' && type?.type !== 'germ';
	const link = editable && (kind === 'link' || kind === 'button');
	const image = editable && kind === 'image';
	const direct =
		!!component &&
		!social &&
		(component === SourceSettings ||
			[
				'clock',
				'countdown',
				'fluid-text',
				'statusphere',
				'githubContributors',
				'mapLocation',
				'youtubeVideo',
				'gif',
				'margin',
				'blueskyMedia',
				'rssFeed'
			].includes(kind));
	const extra =
		!!component &&
		!text &&
		!social &&
		(!direct || kind === 'rssFeed') &&
		kind !== 'button' &&
		!image &&
		(kind !== 'link' || grid);
	return {
		kind,
		text,
		social,
		link,
		image,
		direct,
		label,
		color,
		extra,
		inline: !text && !social && !!(link || image || direct || label),
		settings: !!(text || social || color || extra || !editable),
		onCanvas: text || social
	};
}
