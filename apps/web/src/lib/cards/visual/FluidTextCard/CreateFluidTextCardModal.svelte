<script lang="ts">
	import { Button, Label } from '@atmo-dev/kit';
	import Input from '#lib/components/ui/Input.svelte';
	import Modal from '#lib/components/modal/Modal.svelte';
	import type { CreationModalComponentProps } from '../../types';

	let { item = $bindable(), oncreate, oncancel }: CreationModalComponentProps = $props();

	let text = $state(item.cardData?.text || '');

	function handleCreate() {
		if (!text.trim()) return;
		item.cardData.text = text.trim();
		oncreate();
	}
</script>

<Modal title="Enter text for fluid effect" onclose={oncancel}>
	<div class="mt-2">
		<Label class="mb-1 text-xs">Text</Label>
		<Input
			data-autofocus
			bind:value={text}
			placeholder="Enter your text..."
			autofocus
			onkeydown={(e) => {
				if (e.key === 'Enter') handleCreate();
			}}
		/>
	</div>

	<div class="mt-4 flex justify-end gap-2">
		<Button onclick={oncancel} variant="ghost">Cancel</Button>
		<Button onclick={handleCreate} disabled={!text.trim()}>Create</Button>
	</div>
</Modal>
