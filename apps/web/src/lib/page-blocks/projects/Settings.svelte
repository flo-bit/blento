<script lang="ts">
	import { ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { LAYOUTS, layoutOf, type ProjectLayout } from '#lib/page/projects.ts';
	import type { SettingsProps } from '../types.ts';
	let { ed, section, options }: SettingsProps = $props();
</script>

<div class="grid gap-1.5 text-sm font-medium">
	Layout
	<ToggleGroup
		aria-label="Projects layout"
		class="grid w-full grid-cols-3"
		bind:value={
			() => layoutOf(options.layout),
			(value) => value && ed.setBlock(section, { layout: value as ProjectLayout })
		}
	>
		{#each Object.entries(LAYOUTS) as [value, label] (value)}
			<ToggleGroupItem {value}>{label}</ToggleGroupItem>
		{/each}
	</ToggleGroup>
	<p class="text-base-500 text-xs font-normal">Every Projects section shows all your projects.</p>
</div>
