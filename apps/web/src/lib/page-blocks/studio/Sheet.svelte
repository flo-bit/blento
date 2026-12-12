<script lang="ts">
	import { safeHref } from '#lib/page/safe.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import { place, type Piece } from './scene.ts';
	import Art from './Art.svelte';
	let {
		pieces,
		items,
		thumbnail = false
	}: { pieces: Piece[]; items: (Leaf | null | undefined)[]; thumbnail?: boolean } = $props();
</script>

{#each pieces as piece (piece.key)}
	{@const leaf = items[piece.slot]}
	{@const href = !thumbnail && safeHref(piece.href)}
	{@const label = leaf?.item.cardData.alt || leaf?.item.cardData.text}
	{#if href}
		<a
			{href}
			class="piece"
			style={place(piece)}
			aria-label={typeof label === 'string' && label ? label : href}
		>
			<Art {piece} {leaf} />
		</a>
	{:else}
		<span class="piece" style={place(piece)}><Art {piece} {leaf} /></span>
	{/if}
{/each}

<style>
	.piece {
		position: absolute;
		display: block;
		container-type: inline-size;
		text-decoration: none;
	}
	span.piece {
		pointer-events: none;
	}
	a:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 3px;
	}
</style>
