<script lang="ts">
	// Same offline page for every design. Mounted in place of the guest route by Playwright.
	import { siteTheme } from '#lib/atmo/theme.ts';
	import Site from '#lib/atmo/view/Site.svelte';
	import { applyChoice, designs, suggested } from '#lib/page-editor/design/catalog.ts';
	import type { AtmoView, Leaf } from '#lib/page/types.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import { LOADED_KEYS } from '#lib/page/cards/views.ts';
	import { DID, FIXTURES } from './corners/cards.ts';

	let selection = $state(location.search);
	const theme = $derived.by(() => {
		const query = new URLSearchParams(selection);
		const design = designs.find((d) => d.name === query.get('design')) ?? designs[0];
		const choice = suggested(design);
		if (query.has('dark')) choice.scheme = 'dark';
		if (query.has('custom'))
			choice.overrides = { accent: { r: 247, g: 215, b: 80 }, base: { r: 40, g: 34, b: 67 } };
		return siteTheme(applyChoice({}, suggested(designs.find((d) => d !== design)!), choice));
	});
	const gallery = FIXTURES.find((card) => card.type === 'grain-gallery')!;
	const key = LOADED_KEYS[gallery.type]!(gallery.cardData, DID, 'album');
	const loaded = { [gallery.type]: key === undefined ? gallery.loaded : { [key]: gallery.loaded } };
	const home = location.origin + '/home/';
	function card(
		id: string,
		cardType: string,
		cardData: Record<string, unknown>,
		i: number,
		color?: string
	): Leaf {
		return {
			type: 'leaf',
			id,
			item: {
				id,
				cardType,
				cardData,
				color,
				x: (i % 2) * 4,
				y: Math.floor(i / 2) * 3,
				w: 4,
				h: i < 2 ? 3 : 4,
				mobileX: 0,
				mobileY: i * 5,
				mobileW: 8,
				mobileH: 5
			},
			body: { kind: 'card' },
			span: { narrow: [8, 5], wide: [4, i < 2 ? 3 : 4] }
		};
	}
	const view: AtmoView = $derived({
		did: DID,
		handle: 'ada.example',
		migrated: true,
		base: '',
		title: 'Ada Silva',
		description: 'Photographer in Lisbon.',
		theme,
		empty: false,
		header: { layout: 'bar' },
		navigation: ['Work', 'Journal', 'Contact'].map((label, i) => ({
			label,
			href: '#' + label.toLowerCase(),
			external: false,
			current: i === 0
		})),
		sections: [
			{ type: 'profile', position: 'top', id: 'profile' },
			{
				type: 'grid',
				id: 'work',
				rows: 'square',
				columns: { narrow: 8, wide: 8 },
				placed: true,
				children: [
					card('street', 'image', { image: home + 'lisbon.webp', alt: 'Lisbon' }, 0),
					card(
						'note',
						'text',
						{
							text: '## Field notes\n\nI collect quiet moments on busy streets. These are a few from my walks around Lisbon.'
						},
						1,
						'accent'
					),
					card(
						'journal',
						'link',
						{
							href: 'https://example.com',
							title: 'Sunday with Milo',
							domain: 'journal.example',
							image: home + 'corgi.webp'
						},
						2
					),
					card('album', gallery.type, { ...gallery.cardData, look: 'stack' }, 3)
				]
			}
		]
	});
	const data = $derived({
		did: DID,
		handle: view.handle,
		page: 'blento.self',
		cards: [],
		sections: [],
		publication: {},
		profile: {
			did: DID,
			handle: view.handle,
			displayName: view.title,
			description: view.description,
			avatar: home + 'leo.webp'
		},
		additionalData: loaded,
		updatedAt: 0
	} as unknown as WebsiteData);
	$effect(() => {
		const style = document.createElement('style');
		style.dataset.atmoTheme = '';
		style.textContent = theme.css;
		document.head.append(style);
		return () => style.remove();
	});
</script>

<svelte:window onhashchange={() => (selection = location.hash.slice(1))} />
<div data-designs={designs.map((d) => d.name).join(',')} data-selection={selection}>
	<Site {view} {data} />
</div>
