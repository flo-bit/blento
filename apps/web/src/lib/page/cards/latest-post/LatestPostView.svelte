<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { toFitPosts } from '../fit/adapt.ts';
	import FeedExample from '../articles/FeedExample.svelte';
	import PostCard from '../fit/PostCard.svelte';
	import PostReader from '../fit/PostReader.svelte';
	import type { FitPost } from '../fit/types.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	// `data.loaded`: what `load` returned (`{ feed }`). Read in the browser only when the render
	// had none (`live`), as before.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const guest = $derived(host.did === 'did:example:atmo-guest');
	const live = useLive(
		host,
		(sources) => loads.latestPost(nodeFor('latestPost', settings, host.did), sources),
		() => guest || !!data?.loaded
	);
	const feed = $derived(((data?.loaded ?? live.value) as { feed?: unknown[] } | undefined)?.feed);
	const post = $derived(toFitPosts(feed)[0]);
	let reading = $state.raw<{ post: FitPost; trigger: HTMLElement }>();
</script>

<div inert={editing && !!post} class={['h-full', settings.label && 'pt-8']}>
	{#if post}
		<PostCard
			{post}
			look={settings.look}
			showAuthor={post.author.did !== host.did}
			read={(post, trigger) => (reading = { post, trigger })}
		/>
	{:else if editing && ((guest && !feed) || feed?.length === 0)}
		<FeedExample
			kind="posts"
			look={settings.look}
			hint={guest ? 'Sign in to show your latest post' : 'Post on Bluesky to show it here'}
		/>
	{:else if (guest && !feed) || feed?.length === 0}
		<div class="flex h-full items-center justify-center p-4 text-center text-sm opacity-75">
			{guest ? 'Shows your latest post after sign-in' : 'No posts yet'}
		</div>
	{:else}
		<LiveStatus pending={live.pending} loading="Loading post…" unavailable="Post unavailable" />
	{/if}
</div>
{#if reading}
	{#key reading.post.uri}
		<PostReader post={reading.post} trigger={reading.trigger} close={() => (reading = undefined)} />
	{/key}
{/if}
