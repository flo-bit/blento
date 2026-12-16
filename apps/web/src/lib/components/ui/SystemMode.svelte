<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { SYSTEM_MODE_SCRIPT } from '#lib/helpers/csp.ts';

	// Light or dark as the system has it; a site with a fixed mode sets its own class on its wrapper.
	// The script applies it before first paint. The effect follows a change of the system mode, and
	// replaces the homepage's own choice (its toggle) after a client navigation from there.
	let { lightOnly = false }: { lightOnly?: boolean } = $props();
	const systemLight = new MediaQuery('prefers-color-scheme: light');
	const light = $derived(lightOnly || systemLight.current);
	$effect(() => {
		const root = document.documentElement;
		root.classList.toggle('dark', !light);
		root.style.colorScheme = light ? 'light' : 'dark';
	});
</script>

<svelte:head>
	{#if !lightOnly}
		{@html `<script>${SYSTEM_MODE_SCRIPT}</` + 'script>'}
	{/if}
</svelte:head>
