<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Leaf } from '#lib/page/types.ts';
	import Row from '#lib/atmo/view/Row.svelte';
	import { string } from './model.ts';
	let {
		items,
		options,
		edit,
		card
	}: {
		items: Leaf[];
		options: Record<string, unknown>;
		edit?: Snippet<[Leaf, string, string]>;
		card?: Snippet<[Leaf]>;
	} = $props();
	function split(raw: unknown) {
		const text = string(raw),
			i = text.indexOf('\n');
		return i >= 0 && i <= 45 ? [text.slice(0, i), text.slice(i + 1)] : ['', text];
	}
</script>

<div class="now" class:journal={options.layout === 'journal'}>
	{#each items as item (item.id)}
		{#if item.item.cardType === 'text'}
			{@const [title, value] = split(item.item.cardData?.text)}
			{#if edit || value.trim() || title.trim()}
				<div class="line" data-order-row={edit ? '' : undefined}>
					{#if edit}{@render edit(item, title, value)}{:else}
						{#if title}<strong>{title}</strong>{/if}<span class:full={!title}>{value}</span>
					{/if}
				</div>
			{/if}
		{:else if card}{@render card(item)}
		{:else}<Row leaf={item} section={{ kind: 'now' }} />{/if}
	{/each}
</div>

<style>
	.now {
		container-type: inline-size;
		display: grid;
		gap: 0.45rem;
		min-width: 0;
	}
	.line {
		display: grid;
		position: relative;
		grid-template-columns: 1fr;
		padding: 0.65rem 0.2rem;
		align-items: baseline;
		gap: 0.25rem;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
	.line + .line {
		border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
	}
	.line strong,
	.line :global(.topic) {
		font: inherit;
		font-size: 0.86rem;
		font-weight: 600;
		opacity: 0.72;
	}
	.journal .line {
		display: block;
		font:
			italic 1.24rem/1.45 Georgia,
			serif;
		padding-left: 1rem;
		border-inline-start: 2px solid currentColor;
		border-top: none;
	}
	.journal .line strong,
	.journal .line :global(.topic) {
		display: block;
		font:
			600 0.8rem/1.5 system-ui,
			sans-serif;
		letter-spacing: 0.04em;
		margin-bottom: 0.3rem;
	}
	@container (width>=22rem) {
		.line {
			grid-template-columns: minmax(5rem, 27%) 1fr;
			gap: 1rem;
		}
		.full {
			grid-column: 1/-1;
		}
	}
</style>
