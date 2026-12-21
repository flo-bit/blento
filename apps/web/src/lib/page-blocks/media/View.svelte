<script lang="ts">
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import Body from '#lib/atmo/view/Body.svelte';
	import { getPageHost } from '#lib/page/context.ts';
	import type { ViewProps } from '../types.ts';
	import { preferences } from './media.ts';
	import { mediaItems } from './items.ts';
	import { mediaClock } from './clock.svelte.ts';
	import Layout from './Layout.svelte';
	import Lightbox from './Lightbox.svelte';
	import Picture from './Picture.svelte';
	import Marquee from './Marquee.svelte';
	let { kind, items, options }: ViewProps = $props();
	const host = getPageHost();
	let prefs = $derived(preferences(options));
	const clock = mediaClock(
		() =>
			kind === 'carousel' && items.some((item) => item.body.kind === 'list' && !!item.body.events)
	);
	const slides = $derived(items.flatMap((leaf) => mediaItems(leaf, host, kind, clock())));
	const photos = $derived(slides.flatMap((s) => (s.picture?.src ? [s.picture] : [])));
	let shown = $state<number | null>(null);
</script>

{#if kind === 'gallery' && photos.length}
	<Layout
		{kind}
		{prefs}
		ids={slides.filter((s) => s.picture?.src).map((s) => s.id)}
		ratios={photos.map((p) => p.ratio)}
	>
		{#snippet children(i)}<Picture item={photos[i]} {prefs} open={() => (shown = i)} />{/snippet}
	</Layout>
{:else if kind === 'carousel' && slides.length}
	<Layout {kind} {prefs} ids={slides.map((s) => s.id)} ratios={[]}>
		{#snippet children(i)}
			{@const { leaf, picture } = slides[i]}
			{#if picture}
				<Picture item={picture} {prefs} open={() => (shown = photos.indexOf(picture))} />
			{:else if leaf}
				<BaseCard item={leaf.item} style={leaf.style}>
					<Body {leaf} section={{ kind: 'grid' }} />
				</BaseCard>
			{/if}
		{/snippet}
	</Layout>
{:else if kind === 'marquee' && items.length}
	<Marquee {items} {prefs} />
{/if}
{#if shown !== null && photos[shown]}<Lightbox
		items={photos}
		start={shown}
		close={() => (shown = null)}
	/>{/if}
{#each slides as source, i (i)}
	{#if source.message && kind === 'gallery'}
		<p class="py-3 text-center text-sm">
			{#if source.label && !source.picture && prefs.captions}{source.label}:
			{/if}
			{source.message}
			{#if source.href}<a class="underline" href={source.href}>View on Grain</a>{/if}
		</p>
	{/if}
{/each}
