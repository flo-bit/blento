<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeSrc } from '../../safe.ts';
	import { useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import MediaExample from '../music/MediaExample.svelte';
	import type { Listen } from './types.ts';

	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const username = $derived(String(data?.settings.username ?? '').trim());
	const live = useLive(
		host,
		(sources) => loads.listenbrainzNowPlaying(sources, username),
		() => !username,
		() => username
	);
	const playing = $derived(live.value as Listen | null | undefined);
	const release = $derived(playing?.track_metadata.additional_info?.release_mbid);
	const cover = $derived(
		release ? safeSrc(`https://coverartarchive.org/release/${release}/front-500`) : undefined
	);
	let failedCover = $state<string>();
</script>

{#if editing && !username}
	<MediaExample message="Add a ListenBrainz username" />
{:else if playing}
	{@const artwork = cover && cover !== failedCover}
	<div
		class={[
			'relative flex h-full w-full items-center gap-3 p-3',
			artwork && 'items-end bg-black text-white'
		]}
	>
		{#if artwork}
			<img
				class="absolute inset-0 size-full object-cover"
				src={safeSrc(cover)}
				alt=""
				onerror={() => (failedCover = cover)}
			/>
			<div class="absolute inset-0 bg-linear-to-t from-black/90 via-black/60 to-transparent"></div>
		{:else}
			<svg
				aria-hidden="true"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				class="size-[clamp(2rem,18cqmin,3rem)] shrink-0 rounded-lg bg-current/10 p-2"
			>
				<path d="M9 18V5l12-3v13M9 9l12-3" />
				<circle cx="6" cy="18" r="3" /><circle cx="18" cy="15" r="3" />
			</svg>
		{/if}
		<div class="relative min-w-0 flex-1 text-sm">
			<div class="truncate text-xs">Now playing</div>
			<strong class="block truncate">{playing.track_metadata.track_name}</strong>
			<div class="truncate">{playing.track_metadata.artist_name}</div>
		</div>
	</div>
{:else}
	<div class="grid h-full place-items-center p-2 text-center text-sm" role="status">
		{#if username && live.pending}Checking ListenBrainz…{:else if playing === null}Nothing playing
			right now{:else}Now playing unavailable{/if}
	</div>
{/if}
