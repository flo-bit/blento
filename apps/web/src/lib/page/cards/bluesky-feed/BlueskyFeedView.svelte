<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	type Feed = { feed?: any[]; cursor?: string };
	// `data.loaded`: the first posts `load` read. More pages load in the browser through the
	// host's `morePosts` as the list scrolls.
	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const BlueskyPost = host.post;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.blueskyFeed(nodeFor('blueskyFeed', settings, host.did), sources),
		() => !!data?.loaded
	);
	const first = $derived((data?.loaded ?? live.value) as Feed | undefined);

	let more: any[] = $state([]);
	let next: string | undefined | null = $state(null);
	const feed = $derived(first?.feed ? [...first.feed, ...more] : undefined);
	const cursor = $derived(next === null ? first?.cursor : next);
	let loading = $state(false);

	async function loadMore() {
		if (loading || !cursor || !host.morePosts) return;
		loading = true;
		try {
			const result = await host.morePosts(
				String(settings.did || settings.handle || host.did),
				cursor
			);
			more = [...more, ...(result?.feed ?? [])];
			next = result?.cursor;
		} finally {
			loading = false;
		}
	}

	function handleScroll(e: Event) {
		const el = e.currentTarget as HTMLElement;
		if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
			loadMore();
		}
	}
</script>

<div class="flex h-full flex-col overflow-x-hidden overflow-y-auto p-3" onscroll={handleScroll}>
	{#if feed && feed.length > 0}
		<div class={[settings.label ? 'pt-8' : '']}>
			{#each feed as feedItem, i (`${feedItem.post?.uri ?? 'post'}-${i}`)}
				<BlueskyPost showAvatar compact feedViewPost={feedItem.post} />
				{#if i < feed.length - 1}
					<div
						class="border-base-200 dark:border-base-800 accent:border-base-50/5 my-3 border-t"
					></div>
				{/if}
			{/each}
		</div>
		{#if loading}
			<div class="text-base-400 py-2 text-center text-xs">Loading...</div>
		{/if}
	{:else}
		<div class="text-base-500 flex h-full items-center justify-center text-sm">
			No posts to show
		</div>
	{/if}
</div>
