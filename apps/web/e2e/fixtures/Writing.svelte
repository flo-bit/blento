<script lang="ts">
	import Site from '#lib/atmo/view/Site.svelte';
	import { siteTheme } from '#lib/atmo/theme.ts';
	import type { AtmoView, Leaf } from '#lib/page/types.ts';
	import type { WebsiteData } from '#lib/types.ts';
	import { DID } from './corners/cards.ts';
	import { stories } from './writing.ts';
	const query = new URLSearchParams(location.search);
	const viewName = query.get('layout')!;
	const single = viewName === 'article';
	const entries = stories.map((s, i) => ({
		kind: 'link' as const,
		href: s.link,
		title: s.title,
		date: s.date,
		description: s.summary,
		image: query.has('plain') ? undefined : s.image,
		internal: i === 2
	}));
	const leaf: Leaf = {
		type: 'leaf',
		id: 'writing',
		item: {
			id: 'writing',
			cardData: single
				? { article: true, look: 'editorial', domain: 'journal.example', ...entries[0] }
				: {},
			cardType: single ? 'link' : 'list',
			x: 0,
			y: 0,
			w: 8,
			h: 3,
			mobileW: 8,
			mobileH: 5,
			mobileX: 0,
			mobileY: 0
		},
		body: single
			? { kind: 'card' }
			: { kind: 'list', view: viewName as 'featured', writing: true, entries },
		span: { wide: [8, 3], narrow: [8, 5] }
	};
	const view: AtmoView = {
		did: DID,
		handle: 'ada.example',
		base: '',
		title: 'Field notes',
		description: '',
		migrated: true,
		empty: false,
		navigation: [],
		theme: siteTheme({
			preset: query.get('preset') ?? 'classic-1',
			scheme: query.get('scheme') ?? 'light',
			accent: { r: 250, g: 204, b: 21, name: 'yellow' },
			base: { r: 113, g: 113, b: 123, name: 'zinc' }
		}),
		sections: [
			{
				type: 'flow',
				id: 'stories',
				sectionKind: 'card',
				horizontal: false,
				wrap: false,
				children: [leaf]
			}
		]
	};
	const data = {
		did: DID,
		handle: view.handle,
		page: 'blento.self',
		profile: { did: DID, handle: view.handle },
		publication: {},
		additionalData: {},
		updatedAt: 0
	} as unknown as WebsiteData;
	const style = document.createElement('style');
	style.dataset.atmoTheme = '';
	style.textContent = view.theme.css;
	document.head.append(style);
</script>

<Site {view} {data} />
