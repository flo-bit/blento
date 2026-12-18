<script lang="ts">
	import type { ListEntry } from '#lib/page/types.ts';
	import { toFitPosts } from '#lib/page/cards/fit/adapt.ts';
	import { postPhotos } from './post-photos.ts';
	import { preferences } from './media.ts';
	import Layout from './Layout.svelte';
	import Picture from './Picture.svelte';
	import Lightbox from './Lightbox.svelte';

	let { entries }: { entries: ListEntry[] } = $props();
	const prefs = preferences({});
	const photos = $derived(postPhotos(toFitPosts(entries)));
	let shown = $state<number | null>(null);
</script>

{#if photos.length}
	<Layout kind="gallery" {prefs} ids={photos.map((p) => p.id)} ratios={photos.map((p) => p.ratio)}>
		{#snippet children(i)}<Picture item={photos[i]} {prefs} open={() => (shown = i)} />{/snippet}
	</Layout>
	{#if shown !== null && photos[shown]}<Lightbox
			items={photos}
			start={shown}
			close={() => (shown = null)}
		/>{/if}
{:else}
	<p class="text-base-500 dark:text-base-400 text-sm">No photos in these posts.</p>
{/if}
