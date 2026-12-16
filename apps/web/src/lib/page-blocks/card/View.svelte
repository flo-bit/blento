<script lang="ts">
	import type { Snippet } from 'svelte';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import Body from '#lib/atmo/view/Body.svelte';
	import Row from '#lib/atmo/view/Row.svelte';
	import ListSurface from '#lib/atmo/view/ListSurface.svelte';
	import { cellStyle } from '#lib/page/safe.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import type { ViewProps } from '../types.ts';
	import { appearance, boxed, shape } from './model.ts';

	// One ordinary card as a whole section. A sized card is drawn as in a grid, with its
	// Looks; anything else keeps its own height, as in a list.
	let { items, options, card }: ViewProps & { card?: Snippet<[Leaf, boolean]> } = $props();
	const look = $derived(appearance(options));
	// Transparent is the card's own "None" colour, so every card type already draws it.
	const paint = (leaf: Leaf): Leaf =>
		look.frame === 'clear' ? { ...leaf, item: { ...leaf.item, color: 'transparent' } } : leaf;
</script>

{#if items.length}
	<div
		class="solo-frame"
		data-solo
		data-frame={look.frame}
		data-height={look.height}
		data-align={look.align}
		style={cellStyle({ '--solo-height': look.custom ? `${look.custom}px` : undefined })}
	>
		{#each items as item (item.id)}
			{@const box = boxed(item, !!look.height)}
			{@const leaf = paint(item)}
			<div class={['solo', box ? 'box' : 'flow']} style={box ? cellStyle(shape(leaf)) : undefined}>
				{#if card}
					{@render card(leaf, box)}
				{:else if box}
					<BaseCard item={leaf.item} style={leaf.style}>
						<Body {leaf} section={{ kind: 'grid' }} />
					</BaseCard>
				{:else}
					<ListSurface {leaf}><Row {leaf} section={{ kind: 'links' }} /></ListSurface>
				{/if}
			</div>
		{/each}
	</div>
{/if}

<style>
	.solo-frame {
		container-type: inline-size;
		display: grid;
		gap: 1rem;
	}
	.solo {
		position: relative;
		min-width: 0;
	}
	/* Size-dependent cards get a bounded shape of their own until a height is chosen. */
	.box {
		container-name: card;
		container-type: size;
		width: 100%;
		aspect-ratio: var(--card-shape);
		min-height: 11rem;
		max-height: min(46rem, 88svh);
	}
	@container (width < 34rem) {
		.box {
			aspect-ratio: var(--card-phone-shape);
		}
	}
	[data-height='compact'] {
		--h: clamp(9rem, 24cqw, 15rem);
	}
	[data-height='regular'] {
		--h: clamp(15rem, 40cqw, 26rem);
	}
	[data-height='tall'] {
		--h: clamp(22rem, 58cqw, 40rem);
	}
	[data-height='viewport'] {
		--h: 100svh;
	}
	/* A height dragged on a desktop must not become a tower on a phone. */
	[data-height='custom'] {
		--h: min(var(--solo-height), 170cqw);
	}
	[data-height] .box {
		aspect-ratio: auto;
		min-height: 0;
		max-height: none;
		height: var(--h);
	}
	[data-height] .flow {
		display: grid;
		align-content: center;
		min-height: var(--h);
	}
	[data-height][data-align='start'] .flow {
		align-content: start;
	}
	[data-height][data-align='end'] .flow {
		align-content: end;
	}
	/* Full bleed: the card is the section. No second border, shadow or inset. */
	[data-frame='bleed'] {
		--theme-card-border-width: 0px;
		--theme-card-shadow: none;
	}
	/* The card's own theme scope sets the shadow again; drop it on the card itself. */
	[data-frame='bleed'] :global(.card) {
		--theme-card-shadow: none;
		--blento-shadow-card: none;
	}
	/* One outer radius: the section's when it has a paper, else the card's own. */
	:global(.section-frame:is([data-surface], [data-texture], [data-corners])) [data-frame='bleed'] {
		--blento-radius-card: var(--frame-radius, 0px);
		--theme-card-radius: var(--frame-radius, 0px);
	}
	:global(.section-frame[data-width='full']:not([data-corners], [data-surface], [data-texture]))
		[data-frame='bleed'] {
		--blento-radius-card: 0px;
		--theme-card-radius: 0px;
	}
	/* The card reaches the section's edges unless spacing was chosen. */
	:global(.section-frame.editing:not([data-space]) > section:has([data-solo][data-frame='bleed'])) {
		padding: 0;
	}
	:global(
		.section-frame:not(.editing, [data-space])
			> div[id]:has(> [data-solo][data-solo][data-frame='bleed'])
	) {
		padding: 0;
	}
</style>
