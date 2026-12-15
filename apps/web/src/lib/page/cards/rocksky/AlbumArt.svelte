<script lang="ts">
	import AlbumArt from '../AlbumArt.svelte';
	let { albumArtUrl, alt }: { albumArtUrl?: string; alt: string } = $props();
</script>

<AlbumArt url={albumArtUrl} {alt} />
