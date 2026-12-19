<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import MediaExample from '../music/MediaExample.svelte';
	import { safeSrc } from '../../safe.ts';

	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	// The id goes into the player's address: only YouTube's own id characters.
	const id = $derived(
		/^[A-Za-z0-9_-]{11}$/.test(settings.youtubeId ?? '') ? settings.youtubeId : ''
	);
	const embed = $derived(safeSrc(`https://www.youtube.com/embed/${id}?autoplay=1`));

	const poster = $derived(safeSrc(settings.poster));
	let failedPoster = $state<string>();
	let playingId = $state<string>();
</script>

{#if editing && !settings.youtubeId && !settings.href}
	<MediaExample layout="photo" message="Add a YouTube link" />
{:else if !id}
	<div class="grid h-full place-items-center text-sm">Video unavailable</div>
{:else if playingId === id && !editing}
	<iframe
		class="absolute inset-0 h-full w-full"
		src={embed}
		title="YouTube video player"
		frameborder="0"
		allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
		allowfullscreen
	></iframe>
{:else}
	{#if poster && failedPoster !== poster}
		<img
			class="absolute inset-0 size-full object-cover"
			src={poster}
			alt=""
			onerror={() => (failedPoster = poster)}
		/>
	{/if}
	{#if editing}
		{#if !poster || failedPoster === poster}
			<div class="grid h-full place-items-center text-sm">YouTube video</div>
		{/if}
	{:else}
		<button
			type="button"
			onclick={() => {
				if (settings.showInline || !host.playVideo) playingId = id;
				else host.playVideo?.(id);
			}}
			class="absolute inset-0 flex h-full w-full cursor-pointer items-center justify-center"
		>
			<span class="sr-only">
				{settings.hrefText || 'Play YouTube video'}
			</span>

			<svg
				xmlns="http://www.w3.org/2000/svg"
				class="w-14 text-[#f03] drop-shadow-sm"
				viewBox="0 0 256 180"
			>
				<path
					fill="currentColor"
					d="M250.346 28.075A32.18 32.18 0 0 0 227.69 5.418C207.824 0 127.87 0 127.87 0S47.912.164 28.046 5.582A32.18 32.18 0 0 0 5.39 28.24c-6.009 35.298-8.34 89.084.165 122.97a32.18 32.18 0 0 0 22.656 22.657c19.866 5.418 99.822 5.418 99.822 5.418s79.955 0 99.82-5.418a32.18 32.18 0 0 0 22.657-22.657c6.338-35.348 8.291-89.1-.164-123.134"
				/><path fill="#fff" d="m102.421 128.06l66.328-38.418l-66.328-38.418z" />
			</svg>
		</button>
	{/if}
{/if}
