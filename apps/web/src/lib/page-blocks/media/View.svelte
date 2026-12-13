<script lang="ts">
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import Body from '#lib/atmo/view/Body.svelte';
	import { getPageHost } from '#lib/page/context.ts';
	import type { ViewProps } from '../types.ts';
	import { photo, preferences } from './media.ts';
	import Layout from './Layout.svelte';
	import Lightbox from './Lightbox.svelte';
	import Picture from './Picture.svelte';
	import Marquee from './Marquee.svelte';
	let { kind, items, options }: ViewProps = $props();
	const host = getPageHost();
	let prefs = $derived(preferences(options));
	let photos = $derived(
		kind === 'gallery' ? items.map((leaf) => photo(leaf, host)).filter((item) => item.src) : []
	);
	let shown = $state<number | null>(null);
</script>

{#if kind === 'gallery' && photos.length}
	<Layout {kind} {prefs} ids={photos.map((p) => p.id)} ratios={photos.map((p) => p.ratio)}>
		{#snippet children(i)}<Picture item={photos[i]} {prefs} open={() => (shown = i)} />{/snippet}
	</Layout>
	{#if shown !== null}<Lightbox items={photos} start={shown} close={() => (shown = null)} />{/if}
{:else if kind === 'carousel' && items.length}
	<Layout {kind} {prefs} ids={items.map((leaf) => leaf.id)} ratios={[]}>
		{#snippet children(i)}
			{@const leaf = items[i]}
			<BaseCard item={leaf.item} style={leaf.style}>
				<Body {leaf} section={{ kind: 'grid' }} />
			</BaseCard>
		{/snippet}
	</Layout>
{:else if kind === 'marquee' && items.length}
	<Marquee {items} {prefs} />
{/if}
