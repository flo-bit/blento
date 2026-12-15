<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { toFitPosts } from '../fit/adapt.ts';
	import PostFeed from '../fit/PostFeed.svelte';
	import PostReader from '../fit/PostReader.svelte';
	import type { FitPost } from '../fit/types.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	type Feed = { feed?: unknown[]; cursor?: string };
	// `data.loaded`: the first posts `load` read. The card pages sideways through whole posts
	// and ends in a link to the rest, instead of loading more as it scrolls.
	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.blueskyFeed(nodeFor('blueskyFeed', settings, host.did), sources),
		() => !!data?.loaded
	);
	const first = $derived((data?.loaded ?? live.value) as Feed | undefined);
	const posts = $derived(toFitPosts(first?.feed));
	const actor = $derived(String(settings.did || settings.handle || host.did));
	let reading = $state.raw<{ post: FitPost; trigger: HTMLElement }>();
</script>

<div class={['h-full', settings.label && 'pt-8']}>
	{#if posts.length}
		<PostFeed
			{posts}
			owner={actor}
			more={`https://bsky.app/profile/${encodeURIComponent(actor)}`}
			read={(post, trigger) => (reading = { post, trigger })}
		/>
	{:else if first}
		<div class="flex h-full items-center justify-center p-4 text-center text-sm opacity-75">
			No posts to show
		</div>
	{:else}
		<LiveStatus pending={live.pending} loading="Loading posts…" unavailable="Posts unavailable" />
	{/if}
</div>
{#if reading}
	{#key reading.post.uri}
		<PostReader post={reading.post} trigger={reading.trigger} close={() => (reading = undefined)} />
	{/key}
{/if}
