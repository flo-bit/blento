<script lang="ts">
	import type { DecorationSlot } from './shared';
	import type { Item } from '#lib/types.ts';
	import Card from '#lib/cards/_base/Card/Card.svelte';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';

	let { slot, item }: { slot: DecorationSlot; item?: Item } = $props();

	let rotation = $derived(item?.rotation ?? slot.rotation ?? 0);

	const sideStyle = $derived(
		slot.side === 'left'
			? `left: 0; transform: translate(calc(-1 * var(--tx)), -50%) rotate(${rotation}deg);`
			: `right: 0; transform: translate(var(--tx), -50%) rotate(${rotation}deg);`
	);
</script>

{#if item}
	<div
		class="deco rounded-card absolute z-0 block w-36 overflow-hidden @[42rem]/grid:w-40"
		style="top: {(slot.top ?? 50) + '%'}; {sideStyle}"
	>
		<div class="rounded-card aspect-square w-full overflow-hidden">
			<BaseCard {item}>
				<Card {item} />
			</BaseCard>
		</div>
	</div>
{/if}

<style>
	.deco {
		--tx: 65%;
	}
	@container grid (width >= 42rem) {
		.deco {
			--tx: 55%;
		}
	}
</style>
