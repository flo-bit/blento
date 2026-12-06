<script lang="ts">
	import Site from '#lib/atmo/view/Site.svelte';

	let { data } = $props();
</script>

<Site view={data.atmo} {data} />
