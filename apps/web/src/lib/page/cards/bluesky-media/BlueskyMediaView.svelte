<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import FeedExample from '../articles/FeedExample.svelte';
	import Video from './Video.svelte';

	let { data, editing }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	const image = $derived(safeSrc(settings.image?.fullsize));
	const playlist = $derived(safeSrc(settings.video?.playlist));
	const thumbnail = $derived(safeSrc(settings.video?.thumbnail));
</script>

{#if image}
	<img
		class={[
			'absolute inset-0 h-full w-full object-cover opacity-100 transition-transform duration-300 ease-in-out',
			settings.href ? 'group-hover:scale-102' : ''
		]}
		src={image}
		alt={settings.image.alt}
	/>
{:else if playlist && !editing}
	{#key playlist}<Video video={settings.video} />{/key}
{:else if thumbnail}
	<img
		class="absolute inset-0 h-full w-full object-cover"
		src={thumbnail}
		alt={settings.video.alt ?? ''}
	/>
{:else if editing && !settings.video && !settings.image}
	<FeedExample kind="media" hint="Choose Bluesky media" />
{:else}
	<div class="grid h-full place-items-center p-3 text-center text-sm">
		{playlist ? 'Bluesky video' : 'Media unavailable'}
	</div>
{/if}
{#if !editing && settings.href && (image || playlist || thumbnail)}
	<a
		href={safeHref(settings.href)}
		class="absolute inset-0 z-10 h-full w-full"
		target="_blank"
		rel="noopener noreferrer"
	>
		<span class="sr-only">
			{settings.hrefText ?? 'Learn more'}
		</span>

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
