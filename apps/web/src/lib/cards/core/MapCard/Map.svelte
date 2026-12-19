<script lang="ts">
	import type { Item } from '#lib/types.ts';
	import { hidePlaceLabels } from '#lib/page/cards/atlas/card-labels.ts';
	import { MapLibre, Projection, Marker } from 'svelte-maplibre-gl';
	import { setWorkerUrl, type Map as MapLibreMap } from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

	// Bundling moves MapLibre's module; emit the worker through Vite's worker pipeline.
	// Set it per instance so another map component's module-level default can't override it.
	setWorkerUrl(workerUrl);

	let { item = $bindable(), isEditing = false }: { item: Item; isEditing?: boolean } = $props();

	const center = $derived({
		lng: parseFloat(item.cardData.lon),
		lat: parseFloat(item.cardData.lat)
	});
	let map: MapLibreMap | undefined = $state();

	// Move the map when the location/zoom changes (e.g. edited in the settings sidebar).
	$effect(() => {
		if (!map) return;
		const zoom = item.cardData.zoom;
		map.jumpTo(zoom != null ? { center, zoom } : { center });
	});

	function handleZoom() {
		if (map) {
			map.setCenter(center);
		}
	}
</script>

<div
	class="absolute inset-0 isolate h-full w-full"
	onfocusin={(e) => {
		if (!isEditing && e.target instanceof HTMLElement) e.target.blur();
	}}
>
	<div class="h-full w-full">
		<MapLibre
			bind:map
			autoloadGlobalCss={false}
			class="h-full w-full"
			style="https://tiles.openfreemap.org/styles/liberty"
			zoom={item.cardData.zoom}
			{center}
			attributionControl={false}
			dragPan={false}
			dragRotate={false}
			keyboard={false}
			touchZoomRotate={isEditing}
			scrollZoom={isEditing}
			boxZoom={false}
			pitchWithRotate={false}
			touchPitch={false}
			onload={() => {
				if (map && (item.cardData.name || item.cardData.label)) hidePlaceLabels(map);
			}}
			onzoom={handleZoom}
		>
			<Projection type="globe" />

			<Marker lnglat={center}>
				{#snippet content()}
					<div class="from-accent-400 size-10 rounded-full bg-radial via-transparent p-3">
						<div class="bg-accent-500 size-4 rounded-full ring-2 ring-white"></div>
					</div>
				{/snippet}
			</Marker>
		</MapLibre>
	</div>
</div>
