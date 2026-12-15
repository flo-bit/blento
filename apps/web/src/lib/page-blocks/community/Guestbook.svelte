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
	/* The card view pages through the replies; the layout only changes what a reply is set on. */
	.book {
		container: card / inline-size;
		overflow-wrap: anywhere;
	}
	.book:is(.postal, .notes) {
		--guestbook-row: 7.5rem;
		--guestbook-rule: transparent;
		--guestbook-gap: 0.75rem 0.5rem 0.25rem;
		--guestbook-pad: 1rem 0.875rem 0.625rem;
		--guestbook-radius: 3px;
		--guestbook-shadow: 0 2px 6px #0001;
		--guestbook-paper: color-mix(in srgb, #ffcb4b 20%, transparent);
		--guestbook-paper-hover: color-mix(in srgb, #ffcb4b 30%, transparent);
	}
	.book:is(.postal, .notes) :global(.reply > button) {
		position: relative;
	}
	.book.notes :global(.reply:nth-child(even)) {
		--guestbook-paper: color-mix(in srgb, #ff85bf 17%, transparent);
		--guestbook-paper-hover: color-mix(in srgb, #ff85bf 26%, transparent);
	}
	.book.notes :global(.reply:nth-child(3n)) {
		--guestbook-paper: color-mix(in srgb, #a695ff 19%, transparent);
		--guestbook-paper-hover: color-mix(in srgb, #a695ff 28%, transparent);
	}
	.book.notes :global(.reply > button)::before {
		position: absolute;
		content: '';
		top: -0.48rem;
		left: 39%;
		width: 22%;
		height: 1rem;
		background: #d3b79599;
		transform: rotate(-3deg);
	}
	.book.postal {
		--guestbook-paper: transparent;
		--guestbook-paper-hover: color-mix(in srgb, currentColor 5%, transparent);
		--guestbook-shadow: none;
	}
	.book.postal :global(.reply > button) {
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
</style>
