<script lang="ts">
	import { onMount } from 'svelte';
	import Hls from 'hls.js';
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
		element.muted = true;

		if (Hls.isSupported()) {
			// Use hls.js for browsers that don't support HLS natively
			const hls = new Hls();
			hls.loadSource(video.playlist);
			hls.attachMedia(element);
			hls.on(Hls.Events.MANIFEST_PARSED, () => {
				element.muted = true;
				element.play().catch((e) => {
					console.error('HLS play error:', e);
				});
			});
			return () => hls.destroy();
		} else if (element.canPlayType('application/vnd.apple.mpegurl')) {
			// Safari supports HLS natively. The muted autoplay attribute starts playback.
			const player = element;
			player.src = video.playlist;
			return () => {
				player.pause();
				player.removeAttribute('src');
				player.load();
			};
		}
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
