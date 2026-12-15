<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import Feature from './Feature.svelte';
	import type { MediaMap } from './media.ts';
	import { toReviews, type Review } from './review.ts';
	import ReviewReader from './ReviewReader.svelte';
	import Shelf from './Shelf.svelte';

	// `data.loaded`: the owner's review records; in the browser only when the render had none.
	// Auto is the poster shelf, as the card always was, now in pages of whole posters. The other
	// looks show the newest review. A tap opens the review in place.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.recordList(nodeFor('recentPopfeedReviews', settings, did), sources),
		() => !!data?.loaded
	);
	const feed = $derived((data?.loaded ?? live.value) as unknown[] | undefined);
	const reviews = $derived(toReviews(feed, (owner, blob) => host.blobUrl(owner, blob)));
	// Catalog facts the server resolved for this page, by key. Absent: the records alone.
	const media = $derived((host.loaded?.('tmdbMedia') ?? {}) as MediaMap);
	const mediaOf = (review: Review) => (review.key ? media[review.key] : undefined);
	const look = $derived(String(settings.look ?? 'auto'));
	let reading = $state.raw<{ review: Review; trigger: HTMLElement }>();
	const read = (review: Review, trigger: HTMLElement) => (reading = { review, trigger });
</script>

<div class={['h-full', settings.label && 'pt-8']}>
	{#if reviews.length}
		{#if look === 'featured' || look === 'compact' || look === 'cinematic'}
			<Feature review={reviews[0]} {look} media={mediaOf(reviews[0])} {read} />
		{:else}
			<Shelf {reviews} {read} />
		{/if}
	{:else if feed}
		<div class="flex h-full w-full flex-col items-center justify-center gap-2 text-center text-sm">
			No reviews to show
			{#if editing || host.canEdit?.()}
				<a
					class="underline"
					href="https://popfeed.social/"
					target="_blank"
					rel="noopener noreferrer"
				>
					Review on Popfeed
				</a>
			{/if}
		</div>
	{:else}
		<LiveStatus
			pending={live.pending}
			loading="Loading reviews…"
			unavailable="Reviews unavailable"
		/>
	{/if}
</div>
{#if reading}
	{#key reading.review.uri}
		<ReviewReader
			review={reading.review}
			media={mediaOf(reading.review)}
			trigger={reading.trigger}
			close={() => (reading = undefined)}
		/>
	{/key}
{/if}
