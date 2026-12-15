<script lang="ts">
	import AlbumArt from '../AlbumArt.svelte';
	let { releaseMbid, alt }: { releaseMbid?: string; alt: string } = $props();
</script>

<AlbumArt
	url={releaseMbid ? `https://coverartarchive.org/release/${releaseMbid}/front-250` : undefined}
	{alt}
/>
