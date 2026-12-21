<script lang="ts">
	import { Button, Modal } from '@atmo-dev/kit';
	import FriendsCardSettings from '#lib/cards/social/FriendsCard/FriendsCardSettings.svelte';
	import type { CreationModalComponentProps } from '#lib/cards/types.ts';

	// A Friends node needs at least one actor. Collect the list before inserting it.
	let { item = $bindable(), oncreate, oncancel }: CreationModalComponentProps = $props();
</script>

<Modal title="Friends" bind:open={() => true, (next) => !next && oncancel()}>
	<FriendsCardSettings bind:item onclose={oncancel} />
	<div class="mt-4 flex justify-end gap-2">
		<Button variant="ghost" onclick={oncancel}>Cancel</Button>
		<Button disabled={!item.cardData.friends?.length} onclick={oncreate}>Add card</Button>
	</div>
</Modal>
