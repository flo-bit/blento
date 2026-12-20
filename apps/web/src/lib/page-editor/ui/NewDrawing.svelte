<script lang="ts">
	import { Button, Modal } from '@atmo-dev/kit';
	import type { CreationModalComponentProps } from '#lib/cards/types.ts';
	import EditingDrawCard from '#lib/cards/visual/DrawCard/EditingDrawCard.svelte';

	// The card writer flattens strokes to an SVG. Keep them editable until insertion,
	// and never insert an empty SVG when the picker closes.
	let { item = $bindable(), oncreate, oncancel }: CreationModalComponentProps = $props();
	const empty = $derived(!item.cardData.strokesJson || item.cardData.strokesJson === '[]');
</script>

<Modal title="Drawing" bind:open={() => true, (next) => !next && oncancel()}>
	<div
		class="bg-base-100 dark:bg-base-800 relative mx-auto aspect-square max-h-[55dvh] overflow-hidden rounded-xl"
	>
		<EditingDrawCard bind:item isEditing />
	</div>
	<div class="mt-4 flex justify-end gap-2">
		<Button variant="ghost" onclick={oncancel}>Cancel</Button>
		<Button disabled={empty} onclick={oncreate}>
			{item.id === 'new' ? 'Add drawing' : 'Done'}
		</Button>
	</div>
</Modal>
