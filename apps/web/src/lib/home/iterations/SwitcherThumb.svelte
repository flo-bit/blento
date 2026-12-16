<script lang="ts">
	import type { Swatch } from '#lib/page-editor/design/catalog.ts';
	import type { Block } from './SwitcherLayouts.ts';

	// A layout in miniature, in the colors the page has right now.
	let { blocks, colors }: { blocks: Block[]; colors: Swatch } = $props();
</script>

<svg
	viewBox="0 0 80 60"
	aria-hidden="true"
	style:--paper={'#' + colors[0]}
	style:--ink={'#' + colors[2]}
	style:--pop={'#' + colors[3]}
>
	{#each blocks as { box: [x, y, width, height], tone, round, turn }, i (i)}
		<rect
			{x}
			{y}
			{width}
			{height}
			rx={round}
			class={tone}
			transform={turn ? `rotate(${turn} ${x + width / 2} ${y + height / 2})` : undefined}
		/>
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		background: var(--paper);
	}
	rect {
		fill: var(--ink);
	}
	.pop {
		fill: var(--pop);
	}
	.mid {
		fill: color-mix(in srgb, var(--ink) 48%, var(--paper));
	}
	.soft {
		fill: color-mix(in srgb, var(--ink) 22%, var(--paper));
	}
</style>
