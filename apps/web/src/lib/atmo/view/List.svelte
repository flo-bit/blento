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
		writing = false,
		photoLimit,
		fill = false
	}: {
		entries: ListEntry[];
		carousel?: { more?: string };
		writing?: boolean;
		photoLimit?: number;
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
	// Leave the original stack and binding-specific views intact on older pages.
	const editorial = $derived(
		writing &&
			(view === 'featured' ||
				view === 'list' ||
				view === 'grid' ||
				view === 'carousel' ||
				view === 'headlines')
	);
	const summaries = $derived(
		editorial || view === 'list' || view === 'featured' ? entries.map(summarize) : []
	);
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
{:else if view === 'gallery' || photoLimit}
	<PostGallery {entries} limit={photoLimit} layout={view} />
{:else if editorial}
	<div class="writing min-w-0 wrap-anywhere" data-feed-layout={view} class:fill>
		<div class="stories">
			{#each summaries as item, i (i)}
				{@const date = day(item.date)}
				{@const lead = view === 'featured' && !i}
				{@const archive = view === 'headlines'}
				{#if archive && date && (!i || day(summaries[i - 1].date)?.getUTCFullYear() !== date.getUTCFullYear())}
					<h3 class="year">{date.getUTCFullYear()}</h3>
				{:else if archive && !date && i && day(summaries[i - 1].date)}
					<h3 class="year">Undated</h3>
				{/if}
				<article class:lead class:secondary={view === 'featured' && !lead}>
					{#if !archive && item.image}
						{#key item.image}<img
								src={safeSrc(item.image)}
								alt=""
								decoding="async"
								loading="lazy"
								onerror={(e) => e.currentTarget.setAttribute('hidden', '')}
							/>{/key}
					{/if}
					<div class="copy">
						{#if date}
							<time datetime={date.toISOString()}>
								{date.toLocaleDateString('en-US', {
									year: archive ? undefined : 'numeric',
									month: 'short',
									day: 'numeric',
									timeZone: 'UTC'
								})}
							</time>
						{/if}
						<h4>{@render link(item)}</h4>
						{#if item.excerpt && !archive && (lead || view !== 'featured' || !item.image)}<p>
								{item.excerpt}
							</p>{/if}
					</div>
				</article>
			{/each}
		</div>
	</div>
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

<style>
	.writing {
		container: writing / inline-size;
		--rule: color-mix(in srgb, currentColor 15%, transparent);
	}
	.stories {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: clamp(1rem, 3cqi, 1.75rem);
	}
	.stories article {
		position: relative;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	.stories img {
		width: 100%;
		aspect-ratio: 3/2;
		object-fit: cover;
		border-radius: min(var(--card-inner-radius, 0.8rem), 1rem);
		background: var(--rule);
	}
	.copy {
		display: grid;
		min-width: 0;
		gap: 0.45rem;
		align-content: center;
		flex: 1;
	}
	.stories time {
		font-size: 0.8rem;
		opacity: 0.76;
		font-variant-numeric: tabular-nums;
	}
	.stories h4,
	.year {
		font-family: var(--theme-font-heading);
		font-weight: 650;
		font-size: clamp(1.1rem, 2.7cqi, 1.4rem);
		line-height: 1.2;
		text-wrap: pretty;
	}
	.stories h4,
	.stories p {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		line-clamp: 3;
		-webkit-line-clamp: 3;
		overflow: hidden;
	}
	.stories article:focus-within {
		outline: 2px solid currentColor;
		outline-offset: -2px;
		border-radius: 0.25rem;
	}
	@media (hover: hover) {
		.stories article:has(a:hover) h4 {
			text-decoration: underline;
			text-underline-offset: 0.14em;
			text-decoration-thickness: 1px;
		}
	}
	.stories p {
		font-size: 0.93rem;
		line-height: 1.55;
		opacity: 0.8;
	}
	.stories .lead {
		grid-column: 1/-1;
		gap: clamp(1.1rem, 4cqi, 2.25rem);
	}
	.lead .copy {
		gap: 0.8rem;
	}
	.lead h4 {
		font-size: clamp(1.65rem, 5cqi, 3rem);
		line-height: 1.07;
		letter-spacing: -0.025em;
		text-wrap: balance;
		line-clamp: 4;
		-webkit-line-clamp: 4;
	}
	.lead p {
		font-size: clamp(0.97rem, 2.2cqi, 1.125rem);
		max-width: 60ch;
	}
	.fill .lead img {
		max-height: min(36cqh, 13rem);
	}
	.stories .secondary,
	[data-feed-layout='list'] article {
		flex-direction: row;
		align-items: center;
		border-top: 1px solid var(--rule);
		padding-top: 1rem;
	}
	.stories .secondary img,
	[data-feed-layout='list'] img {
		width: clamp(4.5rem, 19cqi, 6.25rem);
		aspect-ratio: 1;
		flex: none;
	}
	.secondary p,
	[data-feed-layout='list'] p {
		line-clamp: 2;
		-webkit-line-clamp: 2;
	}
	[data-feed-layout='list'] article:first-child {
		border: 0;
		padding: 0;
	}
	[data-feed-layout='list'] .stories {
		gap: 1rem;
	}
	[data-feed-layout='headlines'] .stories {
		gap: 0;
	}
	.year {
		font-size: 1.55rem;
		padding-bottom: 0.65rem;
	}
	.year:not(:first-child) {
		padding-top: 1.6rem;
	}
	[data-feed-layout='headlines'] .copy {
		grid-template-columns: 4rem minmax(0, 1fr);
		align-items: baseline;
		border-top: 1px solid var(--rule);
		padding: 0.9rem 0;
	}
	[data-feed-layout='headlines'] h4 {
		grid-column: 2;
		font-size: clamp(1rem, 2.3cqi, 1.25rem);
	}
	[data-feed-layout='grid'] .stories {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
	}
	[data-feed-layout='carousel'] .stories {
		display: flex;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		overscroll-behavior-x: contain;
		padding-bottom: 0.9rem;
		scrollbar-width: thin;
	}
	[data-feed-layout='carousel'] article {
		flex: 0 0 min(87%, 21rem);
		scroll-snap-align: start;
	}
	[data-feed-layout='carousel'] article:only-child {
		flex-basis: 100%;
	}
	[data-feed-layout='grid'] .copy,
	[data-feed-layout='carousel'] .copy {
		align-content: start;
	}
	@container writing (min-width:38rem) {
		[data-feed-layout='featured'] .stories:has(.secondary:nth-child(3)) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.stories .lead {
			flex-direction: row;
		}
		.lead img {
			width: 50%;
			aspect-ratio: 5/4;
			max-height: 24rem;
		}
		.secondary h4 {
			font-size: clamp(1.125rem, 2.4cqi, 1.4rem);
		}
		[data-feed-layout='list'] .copy {
			grid-template-columns: minmax(0, 1fr) auto;
			column-gap: 1.5rem;
			align-items: baseline;
		}
		[data-feed-layout='list'] time {
			grid-area: 1/2;
		}
		[data-feed-layout='list'] p {
			grid-column: 1;
		}
		[data-feed-layout='list'] img {
			aspect-ratio: 5/4;
		}
	}
</style>
