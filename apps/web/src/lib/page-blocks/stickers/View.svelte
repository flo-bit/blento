<script lang="ts">
	import type { ViewProps } from '../types.ts';
	import type { Snippet } from 'svelte';
	import { safeHref } from '#lib/page/safe.ts';
	import { pin } from './records.ts';
	import Artwork from './Artwork.svelte';
	let {
		items,
		options,
		tool,
		add
	}: ViewProps & { tool?: Snippet<[string, Snippet, boolean]>; add?: Snippet } = $props();
	const refs = $derived(
		Array.isArray(options.pins) ? options.pins.slice(0, 100).flatMap((v) => pin(v) ?? []) : []
	);
</script>

{#if items.length || add}
	<div
		class={[
			'sheet flex flex-wrap items-center gap-3 py-3',
			options.align === 'start'
				? 'justify-start'
				: options.align === 'end'
					? 'justify-end'
					: 'justify-center'
		]}
		class:tilt={options.tilt !== false}
		class:small={options.size === 'small'}
		class:large={options.size === 'large'}
		class:peel={options.outline !== false}
	>
		{#each items as leaf (leaf.id)}
			{@const url = leaf.item.cardData?.href}
			{@const ref = refs.find((r) => r.uri === url)}
			{@const href = ref ? undefined : safeHref(url)}
			{#snippet art()}<span class="art grid size-full place-items-center">
					<Artwork {leaf} {ref} editing={!!tool} tilt={!tool && options.tilt !== false} />
				</span>{/snippet}
			<div class="piece relative aspect-square">
				{#if tool}{@render tool(leaf.id, art, !!ref)}
				{:else if href}<a
						href={safeHref(href)}
						rel="noopener noreferrer"
						target="_blank"
						class="block size-full"
					>
						{@render art()}
					</a>
				{:else}{@render art()}{/if}
			</div>
		{/each}
		{@render add?.()}
	</div>
{/if}

<style>
	.sheet {
		--sticker-size: 6.25rem;
	}
	.small {
		--sticker-size: 4rem;
	}
	.large {
		--sticker-size: 9.5rem;
	}
	.piece {
		width: min(calc(50% - 0.5rem), var(--sticker-size));
	}
	.tilt .piece:nth-child(4n + 1) .art {
		rotate: -8deg;
	}
	.tilt .piece:nth-child(4n + 2) .art {
		rotate: 6deg;
	}
	.tilt .piece:nth-child(4n + 3) .art {
		rotate: -3deg;
	}
	.tilt .piece:nth-child(4n) .art {
		rotate: 11deg;
	}
	.peel .art {
		filter: drop-shadow(2px 0 white) drop-shadow(-2px 0 white) drop-shadow(0 2px white)
			drop-shadow(0 -2px white) drop-shadow(0 3px 3px #0002);
	}
	@media (prefers-reduced-motion: no-preference) {
		.art {
			transition:
				rotate 0.2s,
				scale 0.2s;
		}
		.piece:is(:hover, :focus-within) .art {
			rotate: 0deg !important;
			scale: 1.07;
		}
	}
</style>
