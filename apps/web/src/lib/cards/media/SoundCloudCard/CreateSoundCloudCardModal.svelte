<script lang="ts">
	import { Button, Subheading } from '@atmo-dev/kit';
	import Input from '#lib/components/ui/Input.svelte';
	import Alert from '#lib/components/ui/Alert.svelte';
	import Modal from '#lib/components/modal/Modal.svelte';
	import type { CreationModalComponentProps } from '../../types';

	let { item = $bindable(), oncreate, oncancel }: CreationModalComponentProps = $props();

	let errorMessage = $state('');

	function checkUrl() {
		errorMessage = '';

		const pattern = /^https?:\/\/(www\.)?soundcloud\.com\/[\w-]+(\/[\w-]+)*\/?(\?.*)?$/;
		if (!item.cardData.href || !pattern.test(item.cardData.href)) {
			errorMessage = 'Please enter a valid SoundCloud URL';
			return false;
		}

		return true;
	}
</script>

<Modal open={true} closeButton={false}>
	<Subheading>Enter a SoundCloud track, playlist, or profile URL</Subheading>
	<Input
		bind:value={item.cardData.href}
		placeholder="https://soundcloud.com/artist/track"
		onkeydown={(e) => {
			if (e.key === 'Enter' && checkUrl()) oncreate();
		}}
	/>

	{#if errorMessage}
		<Alert type="error" title="Invalid URL"><span>{errorMessage}</span></Alert>
	{/if}

	<div class="mt-4 flex justify-end gap-2">
		<Button onclick={oncancel} variant="ghost">Cancel</Button>
		<Button
			onclick={() => {
				if (checkUrl()) oncreate();
			}}
		>
			Create
		</Button>
	</div>
</Modal>
