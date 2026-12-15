<script lang="ts">
	import { tick } from 'svelte';
	import MapPicker from '#lib/page-editor/ui/MapPicker.svelte';
	import type { SettingsComponentProps } from '../../types';
	let { item = $bindable(), onclose }: SettingsComponentProps = $props();
</script>

<MapPicker
	initial={item.cardData}
	watercolor={item.cardData.look === 'watercolor'}
	cancel={onclose}
	save={async (pin) => {
		item.cardData = { ...item.cardData, ...pin };
		// CardFields writes the isolated item to history before the sheet unmounts.
		await tick();
		onclose();
	}}
/>
