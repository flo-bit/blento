<script lang="ts">
	import { safeHttpUrl } from '@atmo-dev/kit/urls';
	import { onMount } from 'svelte';
	import Icon from '#lib/page/cards/livestream/Icon.svelte';
	import {
		getAdditionalUserData,
		getDidContext,
		getHandleContext
	} from '#lib/website/data/context.ts';
	import type { ContentComponentProps } from '../../types';
	import RelativeTime from '#lib/page/components/RelativeTime.svelte';
	import Badge from '#lib/page/components/Badge.svelte';
	import { CardDefinitionsByType } from '../..';
	import { isLive, type LatestLivestream } from '.';
	import { browser } from '$app/env';

	let { item = $bindable() }: ContentComponentProps = $props();

	let isLoaded = $state(false);

	const data = getAdditionalUserData();

	let latestLivestream = $state(data[item.cardType] as LatestLivestream | undefined);
	// Live or ended is asked here, when the card is shown: the page's HTML does not know it.
	let online = $state<boolean | undefined>(undefined);

	let did = getDidContext();
	let handle = getHandleContext();

	onMount(async () => {
		if (!latestLivestream) {
			latestLivestream = (await CardDefinitionsByType[item.cardType]?.loadData?.([], {
				did,
				handle
			})) as LatestLivestream | undefined;

			data[item.cardType] = latestLivestream;

			isLoaded = true;
		}
		if (latestLivestream) online = await isLive(did);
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

				<a href={safeHttpUrl(latestLivestream?.href)} target="_blank" rel="noopener noreferrer">
					<div
						class="text-accent-700 dark:text-accent-300 accent:text-accent-950 hover:accent:text-accent-900 hover:text-accent-600 dark:hover:text-accent-400 text-xl font-semibold transition-colors duration-150"
					>
						{latestLivestream?.title}
					</div>
				</a>
			</div>

			{#if browser && latestLivestream?.thumb}
				<a href={safeHttpUrl(latestLivestream?.href)} target="_blank" rel="noopener noreferrer">
					<img
						class="livestream-thumb my-4 max-h-32 w-full rounded-xl object-cover"
						src={latestLivestream?.thumb}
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
