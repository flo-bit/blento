<script lang="ts">
	import { safeHttpUrl, safeLinkHref } from '@atmo-dev/kit/urls';
	import { BlueskyPost } from '#lib/components/bluesky-post/index.ts';
	import type { ListEntry } from '#lib/page/types.ts';
	import { toFitPosts } from '#lib/page/cards/fit/adapt.ts';
	import PostGallery from '#lib/page-blocks/media/PostGallery.svelte';
	import PostFeed from '#lib/page/cards/fit/PostFeed.svelte';
	import PostReader from '#lib/page/cards/fit/PostReader.svelte';
	import type { FitPost } from '#lib/page/cards/fit/types.ts';
	import { safeSrc } from '#lib/page/safe.ts';
	import { hasChannelPoster } from '#lib/page/youtube-channel.ts';
	import { entryDate, summarize, type EntrySummary } from '#lib/page/feed-entry.ts';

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
	const day = entryDate;
	const summaries = $derived(view === 'list' || view === 'featured' ? entries.map(summarize) : []);
	const short = (date: Date) =>
		date.toLocaleDateString('en-us', { year: 'numeric', month: 'short', day: 'numeric' });
</script>

{#snippet link(item: EntrySummary)}
	{#if item.href}<a
			href={item.internal ? safeLinkHref(item.href) : safeHttpUrl(item.href)}
			target={item.internal ? undefined : '_blank'}
			rel={item.internal ? undefined : 'noopener noreferrer'}
			class="after:absolute after:inset-0 after:rounded-[inherit] focus-visible:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2"
		>
			{item.title}
		</a>{:else}{item.title}{/if}
{/snippet}
{#snippet meta(item: EntrySummary)}
	{@const date = day(item.date)}
	{#if item.byline || date}<p
			class="text-base-500 dark:text-base-400 accent:text-accent-950 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs"
		>
			{#if item.byline}<span class="truncate">{item.byline}</span>{/if}
			{#if date}<time class="min-w-0" datetime={date.toISOString()}>{short(date)}</time>{/if}
		</p>{/if}
{/snippet}
{#snippet thumb(item: EntrySummary, cls: string)}
	{#if item.image}<img
			src={safeSrc(item.image)}
			alt={item.alt}
			loading="lazy"
			decoding="async"
			class={['bg-base-200 dark:bg-base-800 object-cover', cls]}
		/>{/if}
{/snippet}

{#if entries.length === 0}
	<p class="text-sm">Nothing here yet.</p>
{:else if posts?.length === 0}
	<p class="text-sm">Posts unavailable</p>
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
{:else if view === 'list'}
	<ul data-feed-layout="list" class="flex min-w-0 flex-col wrap-anywhere">
		{#each summaries as item, index (index)}
			<li
				class="group/row relative flex min-w-0 items-start gap-3 py-3 not-first:border-t not-first:border-current/10"
			>
				<div class="grid min-w-0 flex-1 gap-1">
					{@render meta(item)}
					<p
						class="text-base-900 dark:text-base-50 line-clamp-2 leading-snug font-semibold group-hover/row:underline"
					>
						{@render link(item)}
					</p>
					{#if item.excerpt}<p
							class="text-base-600 dark:text-base-400 accent:text-base-800 line-clamp-2 text-sm"
						>
							{item.excerpt}
						</p>{/if}
				</div>
				{@render thumb(item, 'size-16 shrink-0 rounded-lg sm:size-20')}
			</li>
		{/each}
	</ul>
{:else if view === 'featured'}
	{@const [lead, ...rest] = summaries}
	<div data-feed-layout="featured" class="grid min-w-0 gap-4 wrap-anywhere">
		<article class="group/lead relative grid min-w-0 gap-2 rounded-2xl">
			{@render thumb(
				lead,
				fill
					? 'aspect-[16/9] max-h-[min(35cqh,12rem)] w-full rounded-2xl'
					: 'aspect-[16/9] w-full rounded-2xl'
			)}
			{@render meta(lead)}
			<h3
				class="text-base-900 dark:text-base-50 line-clamp-3 text-xl leading-tight font-semibold group-hover/lead:underline"
			>
				{@render link(lead)}
			</h3>
			{#if lead.excerpt}<p
					class="text-base-600 dark:text-base-400 accent:text-base-800 line-clamp-3 text-sm leading-6"
				>
					{lead.excerpt}
				</p>{/if}
		</article>
		{#if rest.length}<div
				class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-3"
			>
				{#each rest as item, index (index)}
					<article class="group/item relative grid min-w-0 content-start gap-1.5 rounded-xl">
						{@render thumb(item, 'aspect-[3/2] w-full rounded-xl')}
						{@render meta(item)}
						<p
							class="text-base-900 dark:text-base-50 line-clamp-3 text-sm leading-snug font-semibold group-hover/item:underline"
						>
							{@render link(item)}
						</p>
					</article>
				{/each}
			</div>{/if}
	</div>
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
					{#if (view === 'grid' || view === 'carousel') && hasChannelPoster(entry)}
						{@render thumb(summarize(entry), 'mb-2 aspect-video w-full rounded-lg')}
					{/if}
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
