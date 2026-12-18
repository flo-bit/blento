<script lang="ts">
	import { safeHttpUrl, safeLinkHref } from '@atmo-dev/kit/urls';
	import { BlueskyPost } from '#lib/components/bluesky-post/index.ts';
	import type { ListEntry } from '#lib/page/types.ts';
	import { toFitPosts } from '#lib/page/cards/fit/adapt.ts';
	import PostGallery from '#lib/page-blocks/media/PostGallery.svelte';
	import PostFeed from '#lib/page/cards/fit/PostFeed.svelte';
	import PostReader from '#lib/page/cards/fit/PostReader.svelte';
	import type { FitPost } from '#lib/page/cards/fit/types.ts';

	let {
		entries,
		view,
		carousel,
		fill = false
	}: {
		entries: ListEntry[];
		carousel?: { more?: string };
		fill?: boolean;
		view?: 'card' | 'compact' | import('#lib/page/feed.ts').Presentation;
	} = $props();

	// Live post entries already have the author feed's {post} shape. Keep bylines even
	// for a single author: the source need not be the owner of the page.
	const posts = $derived(
		carousel && entries.every((entry) => entry.kind === 'post') ? toFitPosts(entries) : undefined
	);
	let reading = $state.raw<{ post: FitPost; trigger: HTMLElement }>();
	const day = (value: string | undefined) => {
		const date = value ? new Date(value) : undefined;
		return date && !isNaN(date.getTime()) ? date : undefined;
	};
</script>

{#if entries.length === 0 || posts?.length === 0}
	<p class="text-base-500 dark:text-base-400 text-sm">Nothing here yet.</p>
{:else if posts}
	<div
		data-post-carousel
		class={fill
			? 'h-full min-h-0 min-w-0'
			: 'rounded-card bg-base-200/50 dark:bg-base-950/50 h-[clamp(15rem,38dvh,23rem)] min-w-0 overflow-hidden'}
	>
		<PostFeed
			{posts}
			more={carousel?.more}
			read={(post, trigger) => (reading = { post, trigger })}
		/>
	</div>
	{#if reading}
		{#key reading.post.uri}<PostReader
				post={reading.post}
				trigger={reading.trigger}
				close={() => (reading = undefined)}
			/>{/key}
	{/if}
{:else if view === 'gallery'}
	<PostGallery {entries} />
{:else}
	<div
		class={view === 'grid'
			? [
					'grid gap-3 wrap-anywhere [&_article>p]:line-clamp-3 [&>*]:min-w-0 [&>*]:rounded-2xl [&>*]:bg-current/5 [&>*]:p-3',
					entries.some((e) => e.kind === 'post')
						? 'grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))]'
						: 'grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]'
				]
			: view === 'carousel'
				? 'flex snap-x snap-mandatory items-start gap-4 overflow-x-auto overscroll-x-contain pb-3 wrap-anywhere [&>*]:w-[min(88%,22rem)] [&>*]:shrink-0 [&>*]:snap-start [&>*]:rounded-2xl [&>*]:bg-current/5 [&>*]:p-4'
				: view === 'headlines'
					? 'flex flex-col gap-3 wrap-anywhere'
					: ['flex flex-col', view === 'compact' ? 'gap-4' : 'gap-8']}
	>
		{#each entries as entry, index (index)}
			{#if entry.kind === 'post'}
				<BlueskyPost showAvatar compact showLogo={entry.showLogo} feedViewPost={entry.post} />
			{:else}
				{@const date = day(entry.date)}
				<article
					class={[
						'group/article relative isolate flex flex-col',
						view === 'card' && 'bg-base-200/50 dark:bg-base-950/50 rounded-card px-5 py-4'
					]}
				>
					{#if date}
						<time
							datetime={date.toISOString()}
							class="text-base-500 accent:text-accent-950 text-xs"
						>
							{date.toLocaleDateString('en-us', {
								year: 'numeric',
								month: 'short',
								day: 'numeric'
							})}
						</time>
					{/if}
					<div
						class={[
							'text-base-900 dark:text-base-50 leading-6 font-semibold',
							view === 'compact' || view === 'headlines' || view === 'grid'
								? 'text-base'
								: 'text-lg',
							// As before for a list without a view hint: published pages stay as they are.
							view === 'compact' || view === 'headlines'
								? date && 'mt-0.5'
								: view === 'card'
									? date && 'mt-2'
									: 'mt-2'
						]}
					>
						<a
							href={entry.internal ? safeLinkHref(entry.href) : safeHttpUrl(entry.href)}
							target={entry.internal ? undefined : '_blank'}
							rel={entry.internal ? undefined : 'noopener noreferrer'}
						>
							<span class="absolute inset-0"></span>
							{entry.title}
						</a>
						<div
							class="bg-base-200/30 accent:bg-accent-200/20 dark:bg-base-800/30 absolute -inset-2 -z-10 scale-95 rounded-2xl opacity-0 transition-all duration-150 group-hover/article:scale-100 group-hover/article:opacity-100"
						></div>
					</div>
					{#if entry.description && view !== 'headlines'}
						<p class="text-base-600 dark:text-base-400 accent:text-base-800 mt-2 text-sm leading-6">
							{entry.description}
						</p>
					{/if}
				</article>
			{/if}
		{/each}
	</div>
{/if}
