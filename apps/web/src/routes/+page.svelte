<script lang="ts">
	import Frame from '#lib/home/Frame.svelte';
	import Home from '#lib/home/Home.svelte';

	let { data } = $props();
</script>

{#if data.home}
	<Frame><Home /></Frame>
{:else if data.Website}
	<data.Website {data} />
{/if}
