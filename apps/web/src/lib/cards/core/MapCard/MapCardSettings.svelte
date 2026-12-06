<script lang="ts">
	import type { SettingsComponentProps } from '../../types';
	import { Button } from '@atmo-dev/kit';
	import Input from '#lib/components/ui/Input.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import { getZoomLevel } from '.';
	import { SettingsField, SettingsToggle } from '../../_settings';

	let { item = $bindable() }: SettingsComponentProps = $props();

	let search = $state(item.cardData.name ?? '');
	let isFetching = $state(false);

	async function updateLocation() {
		if (!search.trim()) return;
		isFetching = true;
		try {
			const response = await fetch('/api/geocoding?q=' + encodeURIComponent(search));
			if (!response.ok) throw new Error();
			const data = await response.json();
			if (!data.lat || !data.lon) throw new Error();

			item.cardData.lat = data.lat;
			item.cardData.lon = data.lon;
			item.cardData.name = data.display_name?.split(',')[0] || search;
			item.cardData.type = data.class || 'city';
			item.cardData.zoom = Math.max(getZoomLevel(data.class), getZoomLevel(data.type));
			toast.success('Location updated');
		} catch {
			toast.error("Couldn't find that location!");
		} finally {
			isFetching = false;
		}
	}
</script>

<div class="flex flex-col gap-4">
	<SettingsField label="Place">
		<form
			class="flex gap-2"
			onsubmit={(event) => {
				event.preventDefault();
				updateLocation();
			}}
		>
			<Input bind:value={search} class="min-w-0 flex-1" placeholder="Paris, France" />
			<Button
				type="submit"
				variant="secondary"
				loading={isFetching}
				disabled={isFetching || !search.trim()}
			>
				Find
			</Button>
		</form>
	</SettingsField>

	<SettingsToggle
		checked={Boolean(item.cardData.linkToGoogleMaps)}
		onCheckedChange={(value) => (item.cardData.linkToGoogleMaps = value)}
		label="Open Google Maps on click"
	/>
</div>
