<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import RelativeTime from '../../components/RelativeTime.svelte';
	import AlbumArt from './AlbumArt.svelte';

	// `data.loaded`: what `load` read; in the browser only when the render had none.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.recordList(nodeFor('recentRockskyPlays', settings, did), sources),
		() => !!data?.loaded
	);
	interface Artist {
		artist: string;
		name?: string;
	}

	interface PlayValue {
		mbid?: string;
		title: string;
		createdAt?: string;
		artists?: Artist[];
		albumArtUrl?: string;
		spotifyLink?: string;
	}

	interface Play {
		uri: string;
		value: PlayValue;
	}

	const feed = $derived((data?.loaded ?? live.value) as Play[] | undefined);

	function isNumeric(str: string) {
		if (typeof str != 'string') return false;
		return !isNaN(Number(str)) && !isNaN(parseFloat(str));
	}
</script>

{#snippet musicItem(play: Play)}
	<div class="flex w-full items-center gap-3">
		<div class="size-10 shrink-0">
			<AlbumArt albumArtUrl={play.value.albumArtUrl} alt="" />
		</div>
		<div class="min-w-0 flex-1">
			<div class="inline-flex w-full max-w-full justify-between gap-2">
				<div
					class="text-accent-500 accent:text-accent-950 min-w-0 flex-1 shrink truncate font-semibold"
				>
					{play.value.title}
				</div>

				{#if play.value.createdAt}
					<div class="shrink-0 text-xs">
						<RelativeTime
							date={new Date(
								isNumeric(play.value.createdAt)
									? parseInt(play.value.createdAt) * 1000
									: play.value.createdAt
							)}
							locale="en-US"
						/> ago
					</div>
				{:else}
					<div></div>
				{/if}
			</div>
			<div class="my-1 min-w-0 gap-2 truncate text-xs whitespace-nowrap">
				{(play?.value?.artists ?? []).map((a) => a.name).join(', ')}
			</div>
		</div>
	</div>
{/snippet}

<div class="z-10 flex h-full w-full flex-col gap-4 overflow-y-scroll p-4">
	{#if feed && feed.length > 0}
		{#each feed as play (play.uri)}
			{#if play.uri}
				<a
					href={safeHref(`https://rocksky.app/${did}/scrobble/${play.uri.split('/').at(-1)}`)}
					target="_blank"
					rel="noopener noreferrer"
					class="w-full"
				>
					<!-- {#if play.value.spotifyLink}
				<a href={play.value.spotifyLink} target="_blank" rel="noopener noreferrer" class="w-full"> -->
					{@render musicItem(play)}
				</a>
			{:else}
				{@render musicItem(play)}
			{/if}
		{/each}
	{:else if feed}
		<div
			class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
		>
			No recent plays found.
		</div>
	{:else}
		<div
			class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
		>
			Loading plays...
		</div>
	{/if}
</div>
