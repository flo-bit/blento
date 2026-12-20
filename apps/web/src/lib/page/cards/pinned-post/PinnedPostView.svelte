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

	// `data.loaded`: what `load` returned (`{ post, state }`). The browser reads the profile again
	// after mount, so a page served from the store still follows a repin on the next visit.
	let { data, editing = false }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const account = $derived((settings.did as string | undefined) ?? host.did);
	// The guest editor's sandbox (`page-editor/guest.ts`) has no account to read yet.
	const sandbox = $derived(!settings.did && host.did === 'did:example:atmo-guest');
	const live = useLive(
		host,
		(sources) => loads.pinnedPost(nodeFor('pinnedPost', settings, host.did), sources),
		() => sandbox,
		() => account
	);
	type Loaded = Awaited<ReturnType<typeof loads.pinnedPost>>;
	const current = $derived((live.value ?? data?.loaded) as Loaded);
	const post = $derived(toFitPost(current?.post));
	const owner = $derived(editing || !!host.canEdit?.());
	let reading = $state.raw<{ post: FitPost; trigger: HTMLElement }>();
</script>

<div
	inert={editing && !!post}
	class={['h-full', settings.label && 'pt-8']}
	data-pinned={post ? 'post' : current?.state}
>
	{#if post}
		<PostCard
			{post}
			look={settings.look}
			showAuthor={post.author.did !== host.did}
			read={(post, trigger) => (reading = { post, trigger })}
		/>
	{:else if editing && (sandbox || current?.state === 'none')}
		<FeedExample
			kind="posts"
			look={settings.look}
			hint={sandbox
				? 'Sign in to show your pinned post'
				: account === host.did
					? 'Pin a post on Bluesky'
					: 'No pinned post on this account'}
		/>
	{:else if sandbox}
		<div class="flex h-full items-center justify-center p-4 text-center text-sm opacity-75">
			Shows your pinned post after sign-in
		</div>
	{:else if current}
		<div
			role="status"
			class="flex h-full flex-col items-center justify-center gap-1 p-4 text-center text-sm opacity-75"
		>
			{#if owner}
				<span>{current.state === 'missing' ? 'Pinned post unavailable' : 'No pinned post'}</span>
				<span class="text-xs">
					Pin a post on Bluesky{account === host.did ? '' : ' on this account'} to show it here.
				</span>
			{:else}{current.state === 'missing' ? 'Pinned post unavailable' : 'No pinned post'}{/if}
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
