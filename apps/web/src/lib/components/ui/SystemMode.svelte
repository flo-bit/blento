<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { SYSTEM_MODE_SCRIPT } from '#lib/helpers/csp.ts';

	// Light or dark as the system has it; a site with a fixed mode sets its own class on its wrapper.
	// The script applies it before first paint. The effect follows a change of the system mode, and
	// replaces the homepage's own choice (its toggle) after a client navigation from there.
	const light = new MediaQuery('prefers-color-scheme: light');
	$effect(() => {
		const root = document.documentElement;
		root.classList.toggle('dark', !light.current);
		root.style.colorScheme = light.current ? 'light' : 'dark';
	});
</script>

<svelte:head>
	{@html `<script>${SYSTEM_MODE_SCRIPT}</` + 'script>'}
</svelte:head>
