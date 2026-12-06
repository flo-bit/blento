<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import Modal from '../modal/Modal.svelte';

	let { showMobileWarning = $bindable(false) } = $props();

	// Said once per browser, not on every visit to the editor.
	const SEEN_KEY = 'blento:phone-editing-notice';

	function seen() {
		try {
			return localStorage.getItem(SEEN_KEY) === '1';
		} catch {
			return false;
		}
	}

	function close() {
		showMobileWarning = false;
		try {
			localStorage.setItem(SEEN_KEY, '1');
		} catch {
			// Private mode: the notice simply shows again next time.
		}
	}

	let open = $derived(showMobileWarning && !seen());
</script>

<Modal
	bind:open={() => open, (next) => !next && close()}
	title="Editing on a phone"
	class="max-w-sm"
>
	<div class="flex flex-col gap-4">
		<p class="text-base-600 dark:text-base-400 text-sm">
			Tap a card to select it, then drag it or open its settings. Arranging many cards is easier on
			a larger screen.
		</p>
		<Button class="w-full" onclick={close}>Continue</Button>
	</div>
</Modal>
