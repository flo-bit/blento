<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import MediaExample from '../music/MediaExample.svelte';
	import MusicCard from '../music/MusicCard.svelte';
	import { newestFirst, rockskyTracks } from '../music/tracks.ts';

	// `data.loaded`: what `load` read; in the browser only when the render had none. A scrobble is
	// history: this card never says what is playing.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const guest = did === 'did:example:atmo-guest';
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.recordList(nodeFor('recentRockskyPlays', settings, did), sources),
		() => guest || !!data?.loaded
	);
	const feed = $derived((data?.loaded ?? live.value) as unknown[] | undefined);
	const tracks = $derived(newestFirst(rockskyTracks(feed)));
</script>

<div class={['h-full', settings.label && 'pt-8']}>
	{#if tracks.length}
		<MusicCard {tracks} look={settings.look} />
	{:else if editing && guest && !feed}
		<MediaExample
			layout="history"
			look={settings.look}
			message="Sign in to show your Rocksky plays"
		/>
	{:else if feed}
		<div class="flex h-full items-center justify-center text-center text-sm opacity-75">
			No recent plays
		</div>
	{:else}
		<LiveStatus
			pending={live.pending}
			loading="Loading plays…"
			unavailable="Recent plays unavailable"
		/>
	{/if}
</div>
