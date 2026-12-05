<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import Modal from '../modal/Modal.svelte';

	let { showMobileWarning = $bindable(false) } = $props();
</script>

<Modal bind:open={showMobileWarning} title="Editing on a phone" class="max-w-sm">
	<div class="flex flex-col gap-4">
		<p class="text-base-600 dark:text-base-400 text-sm">
			Editing on a phone is experimental. A larger screen works better.
		</p>
		<Button class="w-full" onclick={() => (showMobileWarning = false)}>Continue</Button>
	</div>
</Modal>
