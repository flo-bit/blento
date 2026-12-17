<script lang="ts">
	import Site from '#lib/atmo/view/Site.svelte';
	import type { AtmoView } from '#lib/page/types.ts';
	import type { Choice } from '#lib/page-editor/design/catalog.ts';
	import { layoutAvatar, layoutDocument } from './edit-draft.ts';
	import { applyLayout } from './apply-layout.ts';
	import { documentOf, posts } from './preview-blog.ts';
	import { SITE } from './preview-content.ts';
	import { starterView } from './starter.ts';
	import { page } from '$app/state';
	import type { LayoutId } from './SwitcherLayouts.ts';

	// The starter as it would be published: the records "Make it yours" stores, drawn by the
	// published renderer. Only the address of each page and of each photo is the homepage's.
	let {
		layout,
		choice,
		path = '/',
		href,
		meta
	}: {
		layout: LayoutId;
		choice: Choice;
		/** The page of the starter being shown, `/` for its home page. */
		path?: string;
		/** The homepage address of a page of the starter. */
		href: (path: string) => string;
		/** The homepage's own title, description, address and sharing image, not the starter's. */
		meta: Pick<AtmoView, 'title' | 'description' | 'canonical' | 'openGraphImage'>;
	} = $props();

	// The stored links point at atmo.page; on a local server the files come from here.
	const doc = $derived.by(() => {
		const made = layoutDocument(layout, choice, SITE);
		applyLayout(made, layout);
		return made;
	});
	const picture = $derived(layoutAvatar(layout));
	// A page the starter does not have (an old or edited address) opens its home page.
	const shown = $derived.by(() => {
		const options = {
			media: (url) => url.replace(SITE, page.url.origin),
			link: href,
			icon: picture && page.url.origin + picture,
			postHref: (slug) => {
				const item = doc.pages.find(({ value }) => String(value.path).includes(':rkey'));
				return href(String(item?.value.path ?? '/posts/:rkey').replace(':rkey', slug));
			},
			post: (rkey, back) => {
				const post = posts.find(({ slug }) => slug === rkey);
				return post
					? { ...documentOf(post, back?.href ?? href('/')), ...(back && { back }) }
					: null;
			}
		} satisfies Parameters<typeof starterView>[2];
		return starterView(doc, path, options) ?? starterView(doc, '/', options);
	});
</script>

{#if shown}
	<div class="starter" data-layout={layout}>
		<Site view={{ ...shown.view, ...meta, icon: undefined }} data={shown.data} />
	</div>
{/if}

<style>
	/* Room below the last section for the fixed dock. */
	.starter {
		padding-bottom: calc(5rem + env(safe-area-inset-bottom));
	}
</style>
