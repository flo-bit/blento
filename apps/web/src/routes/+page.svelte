<script lang="ts">
	import Frame from '#lib/home/Frame.svelte';
	import HomeA from '#lib/home/HomeA.svelte';

	let { data } = $props();
</script>

{#if data.home}
	<Frame><HomeA /></Frame>
{:else if data.Website}
	<data.Website {data} />
{/if}
