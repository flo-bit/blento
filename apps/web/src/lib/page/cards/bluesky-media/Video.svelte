<script lang="ts">
	import { onMount } from 'svelte';
	import { playHls } from '../../hls.ts';
	import { safeSrc } from '../../safe.ts';

	const {
		video
	}: {
		video: {
			playlist: string;
			thumbnail: string;
			alt: string;
		};
	} = $props();

	onMount(() => {
		// Ensure muted is set programmatically (some browsers require this)
		const player = element;
		player.muted = true;
		return playHls(player, video.playlist, () => {
			player.muted = true;
			player.play().catch((e) => {
				console.error('HLS play error:', e);
			});
		});
	});

	let element: HTMLVideoElement;
</script>

<img
	src={safeSrc(video.thumbnail)}
	class="absolute inset-0 -z-10 h-full w-full object-cover"
	alt=""
/>
<video
	bind:this={element}
	muted
	loop
	autoplay
	playsinline
	class="absolute inset-0 h-full w-full object-cover"
	aria-label={video.alt}
></video>
