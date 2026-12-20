<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, noAction, type CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import MediaExample from '../music/MediaExample.svelte';
	import Hls from 'hls.js';
	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const qrOverlay = host.qr ?? noAction;
	const settings = $derived(data?.settings ?? {});

	const did = host.did;
	const videoPlaylistUrl = (owner: string, cid: string) =>
		`https://video.bsky.app/watch/${owner}/${cid}/playlist.m3u8`;
	const videoThumbnailUrl = (owner: string, cid: string) =>
		`https://video.bsky.app/watch/${owner}/${cid}/thumbnail.jpg`;

	let element = $state<HTMLVideoElement>();

	// Local preview while a freshly dropped/picked file hasn't been uploaded yet.
	const objectUrl = $derived(settings.objectUrl as string | undefined);
	const cid = $derived(settings.video?.ref?.$link as string | undefined);
	const playlist = $derived(!objectUrl && cid ? videoPlaylistUrl(did, cid) : undefined);
	const thumbnail = $derived(cid ? videoThumbnailUrl(did, cid) : undefined);

	// Attach the HLS stream once the <video> element and playlist are available.
	// hls.js handles browsers without native HLS; Safari plays the playlist directly.
	$effect(() => {
		const el = element;
		if (!el || !playlist || isEditing) return;

		el.muted = true;

		if (Hls.isSupported()) {
			const hls = new Hls();
			hls.loadSource(playlist);
			hls.attachMedia(el);
			hls.on(Hls.Events.MANIFEST_PARSED, () => {
				el.muted = true;
				el.play().catch(() => {});
			});
			return () => hls.destroy();
		} else if (el.canPlayType('application/vnd.apple.mpegurl')) {
			el.src = playlist;
			const onCanPlay = () => {
				el.muted = true;
				el.play().catch(() => {});
			};
			el.addEventListener('canplay', onCanPlay);
			return () => el.removeEventListener('canplay', onCanPlay);
		}
	});
</script>

{#if objectUrl}
	<video
		src={safeSrc(objectUrl)}
		muted
		loop
		autoplay={!isEditing}
		playsinline
		aria-label={settings.alt ?? 'Video'}
		class={[
			'absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-in-out',
			settings.href ? 'group-hover/card:scale-101' : ''
		]}
	></video>
{:else if playlist}
	{#key playlist}
		<video
			bind:this={element}
			muted
			loop
			autoplay={!isEditing}
			playsinline
			poster={safeSrc(thumbnail)}
			aria-label={settings.alt ?? 'Video'}
			class={[
				'absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-in-out',
				settings.href ? 'group-hover/card:scale-101' : ''
			]}
		></video>
	{/key}
{:else if isEditing && !settings.video}
	<MediaExample layout="photo" message="Choose a video" />
{:else}
	<div class="absolute inset-0 flex items-center justify-center text-sm">Video unavailable</div>
{/if}

{#if settings.href && !isEditing}
	<a
		href={safeHref(settings.href)}
		class="absolute inset-0 z-50 h-full w-full"
		target="_blank"
		rel="noopener noreferrer"
		use:qrOverlay={{ context: { title: settings.hrefText ?? 'Learn more' } }}
	>
		<span class="sr-only">{settings.hrefText ?? 'Learn more'}</span>

		<div
			class="bg-base-800/30 border-base-900/30 absolute top-2 right-2 rounded-full border p-1 text-white opacity-50 backdrop-blur-lg group-focus-within:opacity-100 group-hover:opacity-100"
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="2.5"
				stroke="currentColor"
				class="size-4"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="m4.5 19.5 15-15m0 0H8.25m11.25 0v11.25"
				/>
			</svg>
		</div>
	</a>
{/if}
