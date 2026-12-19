<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { onMount } from 'svelte';
	import { getPageHost, type CardData } from '../../context.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import MediaExample from '../music/MediaExample.svelte';
	import MusicCard from '../music/MusicCard.svelte';
	import { listenTracks } from '../music/tracks.ts';
	import type { Listen } from './types.ts';

	// `data.loaded`: the listens `load` read; in the browser only when the render had none.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) =>
			loads.listenbrainzRecentListens(
				nodeFor('listenbrainzRecentListens', settings, host.did),
				sources
			),
		() => !!data?.loaded || !settings.username
	);
	const feed = $derived((data?.loaded ?? live.value) as Listen[] | undefined);
	const history = $derived(listenTracks(feed));

	// Artwork and Vinyl lead with one track, so they ask ListenBrainz what is playing: its own
	// status, once, in the browser. Without an answer the newest listen stays "Last played".
	let now = $state<Listen | null>(null);
	onMount(() => {
		if (!settings.username) return;
		const look = settings.look;
		const sources = host.liveSources?.();
		if (!sources || (look !== 'artwork' && look !== 'vinyl')) return;
		loads.listenbrainzNowPlaying(sources, String(settings.username)).then(
			(listen) => (now = listen as Listen | null),
			() => {}
		);
	});
	const playing = $derived(now ? listenTracks([now])[0] : undefined);
	const tracks = $derived(
		playing
			? [
					{ ...playing, key: 'now', playedAt: undefined },
					...history.filter(
						(track, index) =>
							index > 0 || track.name !== playing.name || track.artist !== playing.artist
					)
				]
			: history
	);
</script>

<div class={['h-full', settings.label && 'pt-8']}>
	{#if tracks.length}
		<MusicCard {tracks} look={settings.look} live={!!playing} label="Recent listens" />
	{:else if editing && !settings.username && !feed}
		<MediaExample layout="history" look={settings.look} message="Add a ListenBrainz username" />
	{:else if feed || !settings.username}
		<p class="flex h-full items-center justify-center p-4 text-center text-sm opacity-75">
			No recent listens found.
		</p>
	{:else}
		<LiveStatus
			pending={live.pending}
			loading="Loading listens…"
			unavailable="Listens unavailable"
		/>
	{/if}
</div>
