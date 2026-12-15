<script lang="ts">
	import type { ContentComponentProps } from '../../types';
	import Map from './Map.svelte';
	import MapCredits from '#lib/page/cards/atlas/MapCredits.svelte';
	import { qrOverlay } from '#lib/components/qr/qrOverlay.svelte.ts';

	let { item = $bindable(), isEditing }: ContentComponentProps = $props();

	const mapsUrl = $derived(
		'https://maps.google.com/maps?q=' +
			encodeURIComponent(item.cardData.lat + ',' + item.cardData.lon)
	);
</script>

{#if item.cardData.look === 'watercolor'}
	{#await import('#lib/page/cards/atlas/Atlas.svelte') then atlas}
		<atlas.default
			lat={Number(item.cardData.lat)}
			lon={Number(item.cardData.lon)}
			zoom={item.cardData.zoom}
			name={item.cardData.name}
			editing={isEditing}
			linked={item.cardData.linkToGoogleMaps}
		/>
	{:catch}<Map bind:item {isEditing} />{/await}
{:else}
	<Map bind:item {isEditing} />
{/if}

{#if item.cardData.linkToGoogleMaps && !isEditing}
	<a
		target="_blank"
		rel="noopener noreferrer"
		href={mapsUrl}
		use:qrOverlay={{ context: { title: 'Google Maps' } }}
	>
		<div class="absolute inset-0 z-100"></div>
		<span class="sr-only">open map</span>
	</a>
{/if}
<!-- Above the maps link, so the credits stay reachable on a linked card. -->
<MapCredits class="z-[101]" />
