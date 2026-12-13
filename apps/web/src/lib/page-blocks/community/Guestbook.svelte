<script lang="ts">
	import CardView from '#lib/page/cards/CardView.svelte';
	import type { ViewProps } from '../types.ts';
	let { items, options }: Pick<ViewProps, 'items' | 'options'> = $props();
</script>

{#each items as item (item.id)}
	{#if item.item.cardType === 'guestbook'}
		<div
			class="book"
			class:postal={options.layout === 'postcards'}
			class:notes={options.layout !== 'classic' && options.layout !== 'postcards'}
		>
			<CardView item={item.item} section={{ kind: 'guestbook' }} legacy={() => undefined} />
		</div>
	{/if}
{/each}

<style>
	.book {
		container: card / inline-size;
		max-height: 34rem;
		overflow: auto;
		overflow-wrap: anywhere;
		scrollbar-width: thin;
	}
	.book:is(.postal, .notes) :global(.replies) {
		columns: auto;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 1.4rem 1rem;
		padding: 1rem 0.25rem;
	}
	.book:is(.postal, .notes) :global(.reply) {
		position: relative;
		min-width: 0;
		margin: 0;
		padding: 1.35rem 1rem 1rem;
		border: none;
		border-radius: 3px;
		box-shadow: 0 2px 6px #0001;
		background: color-mix(in srgb, #ffcb4b 20%, transparent);
	}
	.book.notes :global(.reply:nth-child(even)) {
		background: color-mix(in srgb, #ff85bf 17%, transparent);
	}
	.book.notes :global(.reply:nth-child(3n)) {
		background: color-mix(in srgb, #a695ff 19%, transparent);
	}
	.book.notes :global(.reply)::before {
		position: absolute;
		content: '';
		top: -0.48rem;
		left: 36%;
		width: 28%;
		height: 1rem;
		background: #d3b79599;
		transform: rotate(-3deg);
	}
	.book.postal :global(.reply) {
		background: transparent;
		border: 4px solid;
		border-image: repeating-linear-gradient(
				45deg,
				#cd4760 0 9px,
				transparent 9px 18px,
				#5376bb 18px 27px,
				transparent 27px 36px
			)
			5;
	}
	.book:is(.postal, .notes) :global(.reply article) {
		max-height: none;
	}
</style>
