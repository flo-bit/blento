<script lang="ts">
	// Local corner matrix. Served only through Playwright's module interception (corners.spec.ts):
	// the published renderer's pieces (Site, SectionFrame, Section, BaseCard, Body, Card block)
	// with every card renderer, one theme from the query string. No network, no account.
	import { siteTheme } from '#lib/atmo/theme.ts';
	import Site from '#lib/atmo/view/Site.svelte';
	import type { AtmoView, Leaf, ViewNode } from '#lib/page/types.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import { BODIES, DID, FIXTURES } from './cards.ts';

	const params = new URLSearchParams(location.search);
	const preset = params.get('preset') ?? 'classic-1';
	const theme: Record<string, unknown> = {
		preset,
		scheme: params.get('scheme') ?? 'light',
		accent: { r: 250, g: 204, b: 21, name: params.get('accent') ?? 'yellow' },
		base: { r: 113, g: 113, b: 123, name: 'zinc' }
	};
	for (const key of ['cardRadius', 'surface', 'buttonRadius', 'density'])
		if (params.get(key)) theme[key] = params.get(key);
	const border = params.get('border');
	if (border) theme.designFinish = { weight: 600, border: Number(border) };
	const only = params.get('only');
	const color = params.get('color') ?? undefined;
	const section = params.get('section') ?? 'grid';

	const loaded: Record<string, unknown> = {};
	const leaves: Leaf[] = FIXTURES.flatMap((card, i) => {
		if (only && card.type !== only) return [];
		const id = `c${i}`;
		if (card.loaded !== undefined) {
			// `LOADED_KEYS`: the per-type key a view reads its data under.
			const key: Record<string, string | undefined> = {
				githubProfile: String(card.cardData.user),
				blueskyPost: String(card.cardData.uri),
				blueskyFeed: DID,
				event: id,
				'grain-gallery': String(card.cardData.galleryUri),
				githubContributors: `${card.cardData.owner}/${card.cardData.repo}`,
				rssFeed: String(card.cardData.href)
			};
			const k = key[card.type];
			if (k === undefined) loaded[card.type] = card.loaded;
			else ((loaded[card.type] ??= {}) as Record<string, unknown>)[k] = card.loaded;
		}
		const w = card.w ?? 4,
			h = card.h ?? 2;
		return [
			{
				type: 'leaf',
				id,
				item: {
					id,
					cardType: card.type,
					cardData: card.cardData,
					color: color ?? card.color,
					x: (i % 2) * 4,
					y: Math.floor(i / 2) * 2,
					w,
					h,
					mobileX: 0,
					mobileY: i * 4,
					mobileW: 8,
					mobileH: 4
				},
				body: { kind: 'card' },
				span: { narrow: [8, 4], wide: [w, h] }
			} satisfies Leaf
		];
	});
	if (!only)
		BODIES.forEach((body, n) => {
			const i = FIXTURES.length + n;
			leaves.push({
				type: 'leaf',
				id: `c${i}`,
				item: {
					id: `c${i}`,
					cardType: body.kind === 'social' ? 'bigsocial' : body.kind,
					cardData: {},
					color,
					x: (i % 2) * 4,
					y: Math.floor(i / 2) * 2,
					w: 4,
					h: 2,
					mobileX: 0,
					mobileY: i * 4,
					mobileW: 8,
					mobileH: 4
				},
				body: structuredClone(body) as Leaf['body'],
				span: { narrow: [8, 4], wide: [4, 2] }
			});
		});
	const frame =
		section === 'paper'
			? { surface: 'accent' as const, width: 'wide' as const }
			: section === 'bleed'
				? { width: 'full' as const }
				: undefined;
	const sections: ViewNode[] =
		section === 'grid' || section === 'paper'
			? [
					{
						type: 'grid',
						id: 'grid',
						rows: 'square',
						columns: { narrow: 8, wide: 8 },
						placed: true,
						children: leaves,
						frame
					}
				]
			: leaves.map((leaf) => ({
					type: 'flow',
					id: `card-${leaf.id}`,
					sectionKind: 'card',
					horizontal: false,
					wrap: false,
					options: { frame: section === 'bleed' ? 'bleed' : 'card', height: 'compact' },
					children: [leaf],
					frame: section === 'bleed' ? { surface: 'accent' as const } : undefined
				}));
	const view: AtmoView = {
		did: DID,
		handle: 'ada.example',
		migrated: true,
		base: '',
		title: 'Corners',
		description: '',
		theme: siteTheme(theme),
		navigation: [],
		sections,
		empty: false
	};
	const data = {
		did: DID,
		handle: 'ada.example',
		page: 'blento.self',
		cards: [],
		sections: [],
		publication: {},
		profile: { did: DID, handle: 'ada.example' },
		additionalData: loaded,
		updatedAt: 0
	} as unknown as WebsiteData;
	const style = document.createElement('style');
	style.dataset.atmoTheme = '';
	style.textContent = view.theme.css;
	document.head.append(style);
</script>

<Site {view} {data} />
