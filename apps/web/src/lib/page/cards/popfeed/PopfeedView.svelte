<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import Button from '../../components/Button.svelte';
	import Rating from './Rating.svelte';

	// `data.loaded`: what `load` read; in the browser only when the render had none.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.recordList(nodeFor('recentPopfeedReviews', settings, did), sources),
		() => !!data?.loaded
	);
	const feed = $derived((data?.loaded ?? live.value) as any[] | undefined);
	const canEdit = () => editing || !!host.canEdit?.();
</script>

<div class="z-10 flex h-full gap-4 overflow-x-scroll p-4">
	{#if feed && feed.length > 0}
		{#each feed as review (review.uri)}
			{#if review.value.rating !== undefined && review.value.posterUrl}
				<a
					rel="noopener noreferrer"
					target="_blank"
					class="flex h-full shrink-0"
					href={safeHref(`https://popfeed.social/review/${review.uri}`)}
				>
					<div
						class="relative flex aspect-2/3 h-full flex-col items-center justify-end overflow-hidden rounded-xl p-1"
					>
						<img
							src={safeSrc(review.value.posterUrl)}
							alt=""
							class="bg-base-200 absolute inset-0 -z-10 h-full w-full object-cover"
						/>

						<div
							class="from-base-900/80 absolute right-0 bottom-0 left-0 h-1/3 bg-linear-to-t via-transparent"
						></div>

						<Rating class="z-10 text-lg" rating={review.value.rating} />
					</div>
				</a>
			{/if}
		{/each}
	{:else if feed}
		<div class="flex h-full w-full flex-col items-center justify-center gap-4 text-center text-sm">
			No reviews yet.
			{#if canEdit()}
				<Button href="https://popfeed.social/" target="_blank" rel="noopener noreferrer">
					Review something on Popfeed
				</Button>
			{/if}
		</div>
	{:else}
		<div
			class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full w-full items-center justify-center text-center text-sm"
		>
			Loading reviews...
		</div>
	{/if}
</div>
