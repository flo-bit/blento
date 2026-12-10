<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { onMount } from 'svelte';
	import Badge from '../../components/Badge.svelte';
	import RelativeTime from '../../components/RelativeTime.svelte';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import Icon from './Icon.svelte';

	type LatestLivestream = { createdAt: string; title: string; thumb?: string; href: string };

	// `data.loaded`: the latest stream `load` read. Whether it is live now is minute-level data,
	// read in the browser only (`live`, planning/page-cache.md §7.4).
	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const settings = $derived(data?.settings ?? {});
	const browser = typeof document !== 'undefined';

	const live = useLive(
		host,
		(sources) =>
			loads.latestLivestream(nodeFor('latestLivestream', settings, did), sources, (blob) =>
				host.blobUrl(did, blob)
			),
		() => !!data?.loaded
	);
	const latestLivestream = $derived((data?.loaded ?? live.value) as LatestLivestream | undefined);
	// Set in the browser once the stream was looked for, as before.
	let isLoaded = $state(false);
	// Live or ended is asked here, when the card is shown: the page's HTML does not know it.
	let online = $state<boolean | undefined>(undefined);

	onMount(async () => {
		const sources = host.liveSources?.();
		if (!sources) return;
		if (!data?.loaded) {
			await live.ready;
			isLoaded = true;
		}
		// eslint-disable-next-line no-restricted-properties -- after mount, in the browser
		online = await loads.isLive(sources, Date.now());
	});
</script>

<div class="livestream-card h-full overflow-y-scroll p-4">
	{#if latestLivestream}
		<div class="flex min-h-full flex-col justify-between">
			<div>
				<div class="mb-4 flex items-center gap-2">
					<Icon class="size-6" />
					<div class="font-semibold">Latest Livestream</div>
				</div>

				<div class="mb-2 flex items-center gap-2">
					<div class="text-xs font-medium">
						started <RelativeTime date={new Date(latestLivestream.createdAt)} locale="en-US" /> ago
					</div>
					{#if online === true}
						<Badge size="sm">
							<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
								<circle cx="50" cy="50" r="30" fill="currentColor"></circle>
							</svg>

							<span class="accent:text-base-900">live</span>
						</Badge>
					{:else if online === false}
						<Badge size="sm" class="accent:text-base-900">ended</Badge>
					{:else}
						<div class="h-5.5"></div>
					{/if}
				</div>

				<a href={safeHref(latestLivestream?.href)} target="_blank" rel="noopener noreferrer">
					<div
						class="text-accent-700 dark:text-accent-300 accent:text-accent-950 hover:accent:text-accent-900 hover:text-accent-600 dark:hover:text-accent-400 text-xl font-semibold transition-colors duration-150"
					>
						{latestLivestream?.title}
					</div>
				</a>
			</div>

			{#if browser && latestLivestream?.thumb}
				<a href={safeHref(latestLivestream?.href)} target="_blank" rel="noopener noreferrer">
					<img
						class="livestream-thumb my-4 max-h-32 w-full rounded-xl object-cover"
						src={safeSrc(latestLivestream?.thumb)}
						alt=""
					/>
					<span class="sr-only">open livestream</span>
				</a>
			{/if}
		</div>
	{:else if isLoaded}
		<div class="flex h-full w-full items-center justify-center">No latest stream found!</div>
	{:else}
		<div class="flex h-full w-full items-center justify-center">Looking for the latest stream</div>
	{/if}
</div>

<style>
	.livestream-thumb {
		display: none;
	}

	@container card (height >= 15rem) {
		.livestream-thumb {
			display: block;
		}
	}
</style>
