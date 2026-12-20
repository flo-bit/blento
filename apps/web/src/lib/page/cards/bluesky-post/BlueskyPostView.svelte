<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { toFitPost } from '../fit/adapt.ts';
	import FeedExample from '../articles/FeedExample.svelte';
	import PostCard from '../fit/PostCard.svelte';
	import PostReader from '../fit/PostReader.svelte';
	import type { FitPost } from '../fit/types.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	// `data.loaded`: the post view `load` read; in the browser only when the render had none.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.blueskyPost(nodeFor('blueskyPost', settings, host.did), sources),
		() => !!data?.loaded || !settings.uri
	);
	const post = $derived(toFitPost(data?.loaded ?? live.value));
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
	{:else if editing && !settings.uri}
		<FeedExample kind="posts" look={settings.look} hint="Add a Bluesky post URL" />
	{:else}
		<LiveStatus
			pending={live.pending && !!settings.uri}
			loading="Loading post…"
			unavailable="Post unavailable"
		/>
	{/if}
</div>
{#if reading}
	{#key reading.post.uri}
		<PostReader post={reading.post} trigger={reading.trigger} close={() => (reading = undefined)} />
	{/key}
{/if}
