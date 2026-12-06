<script lang="ts">
	import Home from '#lib/home/Home.svelte';

	let { data } = $props();
</script>

{#if data.home}
	<Home data={data.home} />
{:else if data.Website}
	<data.Website {data} />
{/if}
