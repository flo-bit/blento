<script lang="ts">
	import type { ViewProps } from '../types.ts';
	import { layoutOf } from '#lib/page/projects.ts';
	import { getProjects } from '#lib/page/projects-context.ts';
	import Projects from './Projects.svelte';
	let { options }: ViewProps = $props();
	// Every Projects section shows the account's whole list; the section only picks a layout.
	const source = getProjects();
	const projects = $derived(source?.projects() ?? []);
</script>

{#if projects.length}<Projects {projects} layout={layoutOf(options.layout)} />{/if}
