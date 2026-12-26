<script lang="ts">
	import { onMount } from 'svelte';
	import { playHls } from '#lib/page/hls.ts';
	import type { PostEmbedVideo } from '..';

	const { data }: { data: PostEmbedVideo } = $props();

	onMount(() => {
		const video = element;
		const stop = playHls(video, data.video.playlist);
		let gone = false;
		import('plyr').then(({ default: Plyr }) => {
			if (gone) return;
			new Plyr(video, {
				controls: [
					'play-large',
					'play',
					'progress',
					'current-time',
					'mute',
					'volume',
					'fullscreen'
				],
				ratio: data.video.aspectRatio
					? `${data.video.aspectRatio.width}:${data.video.aspectRatio.height}`
					: '16:9'
			});
		});
		return () => {
			gone = true;
			stop();
		};
	});

	let element: HTMLMediaElement;
</script>

<svelte:head>
	<link rel="stylesheet" href="https://cdn.plyr.io/3.7.8/plyr.css" />
</svelte:head>

<div
	style={data.video.aspectRatio
		? `aspect-ratio: ${data.video.aspectRatio.width} / ${data.video.aspectRatio.height}`
		: 'aspect-ratio: 16 / 9'}
	class="border-base-300 dark:border-base-400/40 w-full max-w-full overflow-hidden rounded-2xl border"
>
	<video bind:this={element} class="h-full w-full" aria-label={data.video.alt}></video>
</div>

<style>
	* {
		--plyr-color-main: var(--color-accent-500);
	}
	/* Plyr sets a 200px minimum: fit narrow grid cells instead of overflowing them. */
	div :global(.plyr) {
		min-width: 0;
	}
	div :global(.plyr__time) {
		white-space: nowrap;
	}
	div {
		container-type: inline-size;
	}
	@container (max-width: 20rem) {
		div :global(.plyr__volume input) {
			display: none;
		}
		div :global(.plyr__volume) {
			min-width: 0;
			max-width: none;
			width: auto;
			flex: none;
		}
	}
	@container (max-width: 14rem) {
		div :global(.plyr__time) {
			display: none;
		}
	}
</style>
