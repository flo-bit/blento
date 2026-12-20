<script lang="ts">
	import FeedExample from '../../page/cards/articles/FeedExample.svelte';
	import { feedTitle, type Feed } from '../../page/feed.ts';
	import { emptyFeed, guestFeed } from '../feed-status.ts';
	let {
		feed,
		edit,
		guest,
		message,
		grid = false
	}: { feed: Feed; edit: () => void; guest: boolean; message?: string; grid?: boolean } = $props();
	const source = $derived(feed.sources[0]);
	const status = $derived(message ?? (guest ? guestFeed : emptyFeed));
	const example = $derived(status === guestFeed || status === emptyFeed);
	const choose = $derived(
		guest &&
			feed.sources.length === 1 &&
			!source.authorDid &&
			!source.publication &&
			['blog', 'posts'].includes(source.kind)
	);
</script>

<button
	type="button"
	data-draggable
	class={[
		'group/feed relative flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-2xl p-3 transition-colors hover:bg-current/5 focus-visible:outline-2 focus-visible:-outline-offset-2 motion-reduce:transition-none',
		grid ? 'h-full justify-center text-center' : 'bg-current/[.035] text-left'
	]}
	onclick={(event) => {
		event.stopPropagation();
		edit();
	}}
>
	{#if example}
		<span
			class={grid
				? 'absolute inset-0'
				: 'relative h-20 w-1/3 max-w-36 shrink-0 overflow-hidden rounded-lg bg-current/5'}
		>
			<span
				class={grid ? 'contents' : 'absolute inset-0 h-[200%] w-[200%] origin-top-left scale-50'}
			>
				<FeedExample kind={source.kind} look={feed.presentation} />
			</span>
		</span>
	{/if}
	<span
		class={[
			'relative grid min-w-0 gap-1',
			grid &&
				example &&
				'bg-base-50 dark:bg-base-900 text-base-900 dark:text-base-50 rounded-xl px-3 py-2'
		]}
	>
		<span class="sr-only">Edit source:</span>
		<span class="line-clamp-2 text-sm font-semibold wrap-anywhere">{feedTitle(feed)}</span>
		{#if !choose || status !== guestFeed}
			<span class={['text-sm opacity-80', grid && example && '[@container(height<10rem)]:sr-only']}>
				{status}
			</span>
		{/if}
		<span
			class="text-sm font-medium underline decoration-current/40 underline-offset-3 group-hover/feed:decoration-current group-focus-visible/feed:decoration-current"
		>
			{choose ? 'Choose account' : 'Edit sources'}
		</span>
	</span>
</button>
