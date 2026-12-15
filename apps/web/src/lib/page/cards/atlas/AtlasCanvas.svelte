<script lang="ts">
	import { untrack } from 'svelte';
	import { MapLibre, Marker, AttributionControl } from 'svelte-maplibre-gl';
	import { setWorkerUrl, type Map as MapLibreMap, type StyleSpecification } from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import style from './watercolor.json';
	import { WatercolorLayer } from './watercolor.ts';
	// Florian’s Watercolor Atlas: Liberty with the Watercolor palette baked in,
	// then one geographic pigment pass below the labels. Same public tiles as Map.
	let {
		lat,
		lon,
		zoom = 1,
		interactive = false,
		watercolor = true,
		onpick
	}: {
		lat: number;
		lon: number;
		zoom?: number;
		interactive?: boolean;
		watercolor?: boolean;
		onpick?: (lat: number, lon: number, zoom: number) => void;
	} = $props();
	setWorkerUrl(workerUrl);
	let map = $state.raw<MapLibreMap>();
	const center = $derived({ lng: lon, lat });
	const options = $derived({
		style: watercolor
			? (style as StyleSpecification)
			: 'https://tiles.openfreemap.org/styles/liberty'
	});
	export function zoomBy(step: number) {
		if (map) map.jumpTo({ zoom: Math.round(map.getZoom()) + step });
	}
	function moved() {
		if (!map || !onpick) return;
		const zoom = Math.round(map.getZoom());
		if (Math.abs(map.getZoom() - zoom) > 0.00001) {
			map.jumpTo({ zoom });
			return;
		}
		const point = map.getCenter().wrap();
		untrack(() => onpick?.(point.lat, point.lng, zoom));
	}
	const attribution =
		'<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · <a href="/licenses/osm-liberty.md" target="_blank" rel="noopener">Liberty</a> · <a href="/licenses/mapbox-open-styles.md" target="_blank" rel="noopener">Mapbox</a>';
	function loaded() {
		if (!map || !watercolor) return;
		// MapLibre starts compact credits expanded. On a small tile they cover the pin.
		const container = map.getContainer();
		if (!onpick && (container.clientWidth < 320 || container.clientHeight < 180)) {
			container.querySelector<HTMLElement>('details.maplibregl-compact[open] > summary')?.click();
		}
		try {
			map.addLayer(
				new WatercolorLayer(),
				style.layers.find((layer) => layer.type === 'symbol')?.id
			);
		} catch {
			/* The palette and markers remain usable without WebGL postprocessing. */
		}
	}
	$effect(() => {
		if (!onpick) map?.jumpTo({ center, zoom });
	});
</script>

<MapLibre
	bind:map
	class="size-full"
	{...options}
	{center}
	{zoom}
	onload={loaded}
	onmoveend={onpick ? moved : undefined}
	onclick={onpick ? (event) => map?.jumpTo({ center: event.lngLat }) : undefined}
	{...onpick ? { dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0 } : {}}
	autoloadGlobalCss={false}
	attributionControl={false}
	{interactive}
	scrollZoom={interactive}
>
	{#if !onpick}<Marker lnglat={center}>
			{#snippet content()}<div
					class="bg-accent-500 size-4 rounded-full ring-2 ring-white"
				></div>{/snippet}
		</Marker>{/if}
	<AttributionControl compact customAttribution={watercolor ? attribution : undefined} />
</MapLibre>
