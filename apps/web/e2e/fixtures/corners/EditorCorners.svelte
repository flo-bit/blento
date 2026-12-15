<script lang="ts">
	// The corner matrix in the real editor: the same fixture cards as stored nodes, the theme from
	// the query string, the page's loaded data as the editor's view. Local only, never published.
	import PageEditor from '#lib/page-editor/PageEditor.svelte';
	import { guestData } from '#lib/page-editor/guest.ts';
	import { blankDocument, blankSection } from '@atmo-dev/kit/page-editor/core';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { cardNode } from '@blento/legacy-migrate';
	import { DID, FIXTURES } from './cards.ts';

	const params = new URLSearchParams(location.search);
	const doc = blankDocument(DID, '3lcqwrgw7yy22');
	doc.origin = 'stored';
	doc.site.cid = 'bafysite';
	doc.site.value.name = 'Corners';
	const theme: Record<string, unknown> = {
		preset: params.get('preset') ?? 'classic-1',
		scheme: params.get('scheme') ?? 'light',
		accent: { r: 250, g: 204, b: 21, name: 'yellow' },
		base: { r: 113, g: 113, b: 123, name: 'zinc' }
	};
	for (const key of ['cardRadius', 'surface']) if (params.get(key)) theme[key] = params.get(key);
	const border = params.get('border');
	if (border) theme.designFinish = { weight: 600, border: Number(border) };
	doc.site.value.theme = theme as never;
	doc.pages[0].cid = 'bafypage';
	const grid = blankSection('grid', 'grid');
	const color = params.get('color') ?? undefined;
	const loaded: Record<string, unknown> = {};
	grid.children = FIXTURES.flatMap((card, i) => {
		// Cards that only load in the browser are left to the published matrix.
		if (card.type === 'plyr-fm' || card.type === 'mapLocation') return [];
		if (
			card.loaded !== undefined &&
			![
				'githubProfile',
				'blueskyPost',
				'blueskyFeed',
				'event',
				'grain-gallery',
				'githubContributors',
				'rssFeed'
			].includes(card.type)
		)
			loaded[card.type] = card.loaded;
		const { node } = cardNode(
			{
				id: `c${i}`,
				cardType: card.type,
				cardData: structuredClone(card.cardData),
				color: color ?? card.color,
				x: (i % 2) * 4,
				y: Math.floor(i / 2) * 2,
				w: 4,
				h: 2,
				mobileX: 0,
				mobileY: i * 4,
				mobileW: 8,
				mobileH: 4
			},
			{ did: DID }
		);
		return node ? [node as unknown as PageNode] : [];
	});
	doc.pages[0].value.sections = [grid];
	const data = { ...guestData, did: DID, handle: 'ada.example', additionalData: loaded };
</script>

<PageEditor data={data as never} v3={{ doc, views: {}, write: false, base: '' }} />
