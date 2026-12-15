<script lang="ts">
	import Modal from '#lib/components/modal/Modal.svelte';
	import MapPicker from '#lib/page-editor/ui/MapPicker.svelte';
	import type { CreationModalComponentProps } from '../../types';
	let { item = $bindable(), oncreate, oncancel }: CreationModalComponentProps = $props();
</script>

<Modal title="Add a map" onclose={oncancel}>
	<MapPicker
		creating
		initial={item.cardData}
		watercolor={item.cardData.look === 'watercolor'}
		cancel={oncancel}
		save={(pin) => {
			item.cardData = { ...item.cardData, ...pin };
			oncreate();
		}}
	/>
</Modal>
