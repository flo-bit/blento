<script lang="ts">
	import Site from '#lib/atmo/view/Site.svelte';
	import { layoutDocument } from '#lib/home/iterations/edit-draft.ts';
	import { readStyle } from '#lib/home/iterations/preview-choice.ts';
	import { starterView } from '#lib/home/iterations/starter.ts';
	import { layoutCode } from '#lib/page/layout-link.ts';
	import type { PageNode } from '@atmo-dev/kit/page';

	const handle = 'noor.example.com';
	const did = 'did:example:noor';
	const params = new URLSearchParams(location.search);
	const doc = layoutDocument('gallery', readStyle(params), location.origin);
	doc.site.value.name = 'Noor Haddad';
	const { view, data } = starterView(doc, {
		media: (url) => url,
		icon: '/home/preview/portrait.webp'
	});
	view.did = data.did = did;
	view.handle = data.handle = handle;
	view.base = params.has('demo') ? '' : `/p/${handle}`;
	view.shareImage = `${location.origin}/${did}/og.jpg?v=abc`;
	data.publication.url = 'https://noor.example.org/';
	if (params.has('opt-in'))
		view.layoutCode = layoutCode(doc.pages[0].value.sections as PageNode[], doc.site.value.theme);
</script>

<Site {view} {data} />
