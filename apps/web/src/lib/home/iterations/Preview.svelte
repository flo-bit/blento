<script lang="ts">
	import Site from '#lib/atmo/view/Site.svelte';
	import type { AtmoView } from '#lib/page/types.ts';
	import type { Choice } from '#lib/page-editor/design/catalog.ts';
	import { layoutAvatar, layoutDocument } from './edit-draft.ts';
	import { applyLayout } from './apply-layout.ts';
	import { SITE } from './preview-content.ts';
	import { starterView } from './starter.ts';
	import { page } from '$app/state';
	import type { LayoutId } from './SwitcherLayouts.ts';

	// The starter as it would be published: the records "Make it yours" stores, drawn by the
	// published renderer. Only the address of each page and of each photo is the homepage's.
	let {
		layout,
		choice,
		profile,
		meta
	}: {
		layout: LayoutId;
		choice: Choice;
		profile?: { name: string; description?: string; avatar?: string };
		/** The homepage's own title, description, address and sharing image, not the starter's. */
		meta: Pick<AtmoView, 'title' | 'description' | 'canonical' | 'openGraphImage'>;
	} = $props();

	// The stored links point at atmo.page; on a local server the files come from here.
	const doc = $derived.by(() => {
		const made = layoutDocument(layout, choice, SITE);
		applyLayout(made, layout);
		if (layout === 'blank') made.site.value.name = 'Your name';
		if (profile) {
			made.site.value.name = profile.name;
			made.site.value.description = profile.description ?? '';
		}
		return made;
	});
	const picture = $derived(layoutAvatar(layout));
	const shown = $derived(
		starterView(doc, {
			media: (url) => url.replace(SITE, page.url.origin),
			icon: profile ? profile.avatar : picture && page.url.origin + picture
		})
	);
</script>

{#if shown}
	<div class="starter" data-layout={layout}>
		<Site view={{ ...shown.view, ...meta, icon: undefined }} data={shown.data} />
	</div>
{/if}

<style>
	/* Short templates must still let the hero scroll away, or the dock hides itself. */
	.starter {
		min-height: 100dvh;
		padding-bottom: calc(5rem + env(safe-area-inset-bottom));
	}
	/* Leave the last link reachable above the raised samples while browsing styles. */
	:global(body:has([data-fan][aria-expanded='true'])) .starter {
		padding-bottom: calc(19rem + env(safe-area-inset-bottom));
	}
</style>
