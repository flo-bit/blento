<script lang="ts">
	import Card from '#lib/cards/_base/Card/Card.svelte';
	import type { Leaf } from '../types.ts';
	import Document from './Document.svelte';
	import List from './List.svelte';

	// The inside of a card: an existing card component, or one of the few new bodies.
	let { leaf }: { leaf: Leaf } = $props();
	const body = $derived(leaf.body);
</script>

{#if body.kind === 'card'}
	<Card item={leaf.item} />
{:else if body.kind === 'image'}
	<img
		class={[
			'absolute inset-0 h-full w-full object-contain',
			body.invertInDark && 'accent:invert dark:invert'
		]}
		src={body.src}
		alt={body.alt}
	/>
{:else if body.kind === 'list'}
	<div class={['h-full overflow-y-auto p-6', leaf.item.cardData.label && 'pt-12']}>
		<List entries={body.entries} />
	</div>
{:else if body.kind === 'document'}
	<div class="h-full overflow-y-auto p-6">
		<Document document={body.document} />
	</div>
{:else}
	<div class="flex h-full flex-col justify-center gap-1 p-4">
		<div class="text-base-900 dark:text-base-50 text-lg font-bold">{body.title}</div>
		{#if body.description}
			<div class="text-base-600 dark:text-base-400 accent:text-base-800 text-sm">
				{body.description}
			</div>
		{/if}
	</div>
{/if}
