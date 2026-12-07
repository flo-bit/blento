<script lang="ts">
	import Site from '#lib/atmo/view/Site.svelte';
	import Website from '#lib/website/view/Website.svelte';
	import Home from '#lib/home/Home.svelte';

	let { data } = $props();
</script>

{#if data.homepage}
	<Home />
{:else if data.atmo}
	<Site view={data.atmo} {data} />
{:else}
	<Website {data} />
{/if}
