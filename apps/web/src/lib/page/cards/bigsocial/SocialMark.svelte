<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Link } from '@sketchyicons/svelte';
	import { platformSvg } from '../../platforms.ts';
	import { getPageHost } from '../../context.ts';
	import { imageSrc } from '../../safe.ts';
	import { brand } from './marks.ts';
	let { platform, image }: { platform: string; image?: unknown } = $props();
	const host = getPageHost();
	const custom = $derived(imageSrc(image, host));
</script>

<span aria-hidden="true" data-mark={custom ? 'custom' : platform}>
	{#if custom}<img
			alt=""
			src={custom}
			draggable="false"
		/>{:else if brand(platform)}{@html platformSvg(platform)}{:else}<Icon
			img={Link}
			class="fill-none!"
		/>{/if}
</span>

<style>
	span {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
	}
	span :global(svg),
	img {
		width: 100%;
		height: 100%;
		fill: currentColor;
	}
	img {
		object-fit: contain;
		border-radius: 20%;
	}
	[data-mark='youtube'],
	[data-mark='soundcloud'] {
		scale: 1.13;
	}
	[data-mark='bluesky'],
	[data-mark='discord'] {
		scale: 1.06;
	}
	[data-mark='instagram'] {
		scale: 0.94;
	}
	[data-mark='x'],
	[data-mark='twitter'] {
		scale: 0.89;
	}
</style>
