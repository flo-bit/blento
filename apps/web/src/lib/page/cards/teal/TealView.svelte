<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import MusicCard from '../music/MusicCard.svelte';
	import { newestFirst, playingNow, tealTracks } from '../music/tracks.ts';

	// `data.loaded`: what `load` read; in the browser only when the render had none.
	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.recordList(nodeFor('recentTealFMPlays', settings, did), sources),
		() => !!data?.loaded
	);
	const feed = $derived((data?.loaded ?? live.value) as unknown[] | undefined);
	const tracks = $derived(newestFirst(tealTracks(feed)));

	// teal.fm records when a play started, not whether it still plays. For five minutes after the
	// newest play began the card says "Playing now"; then it reads "Last played" again. Decided in
	// the browser (the page's HTML is the same whenever it is rendered) and rechecked when the
	// tab comes back.
	let playing = $state(false);
	$effect(() => {
		const newest = tracks[0];
		let timer: ReturnType<typeof setTimeout> | undefined;
		function check() {
			clearTimeout(timer);
			// eslint-disable-next-line no-restricted-properties -- an effect: the browser only
			const state = playingNow(newest, Date.now());
			playing = state.live;
			if (state.expiresIn !== undefined) timer = setTimeout(check, state.expiresIn + 50);
		}
		check();
		document.addEventListener('visibilitychange', check);
		return () => {
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', check);
		};
	});
</script>

<div class={['h-full', settings.label && 'pt-8']}>
	{#if tracks.length}
		<MusicCard {tracks} look={settings.look} live={playing} />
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
