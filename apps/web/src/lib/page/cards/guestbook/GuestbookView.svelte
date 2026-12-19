<script lang="ts">
	import { onMount } from 'svelte';
	import { siBluesky } from 'simple-icons';
	import Button from '../../components/Button.svelte';
	import { getPageHost } from '../../context.ts';
	import { cellStyle, safeHref } from '../../safe.ts';
	import { toFitPosts } from '../fit/adapt.ts';
	import Pager from '../fit/Pager.svelte';
	import PostReader from '../fit/PostReader.svelte';
	import type { FitPost } from '../fit/types.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import type { ViewProps } from '../views.ts';
	import AppExample from '../apps/AppExample.svelte';
	import Entry from './Entry.svelte';

	// `data.loaded`: the replies `load` read, newest first. Read again in the browser on mount,
	// so a new entry shows before the stored page is renewed (as before).
	//
	// The book pages sideways through whole replies instead of scrolling: each page holds as many
	// rows as the card has room for, in up to three columns. A reply opens in the reader, which
	// has the whole message, its links and its media.
	let { data, section, editing }: ViewProps = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const href = $derived(safeHref(settings.href));
	// A guestbook section has no card to fill: the book is as tall as its replies need.
	const auto = $derived(section?.kind === 'guestbook');

	type Reply = { $type: string; post: unknown };
	// svelte-ignore state_referenced_locally
	const stored = data?.loaded as Reply[] | undefined;
	let replies = $state.raw<Reply[]>(stored ?? []);
	let fresh = $state.raw<Reply[]>();
	let pending = $state(true);
	let unavailable = $state(false);
	let paged = $state(false);
	let reading = $state.raw<{ post: FitPost; trigger: HTMLElement }>();
	const posts = $derived(toFitPosts(replies));
	// In a section the page is known without measuring: up to four rows of one, two or three
	// columns, and never more rows than the replies fill.
	const rows = $derived([1, 2, 3].map((cols) => Math.min(4, Math.ceil(posts.length / cols))));
	// A card never has more rows than its replies fill, so a few replies spread over the columns.
	const fill = $derived([1, 2, 3].map((cols) => Math.min(6, Math.ceil(posts.length / cols) || 1)));
	const count = $derived(`${posts.length} ${posts.length === 1 ? 'reply' : 'replies'}`);

	onMount(async () => {
		const sources = settings.uri ? host.liveSources?.() : undefined;
		if (!settings.uri || !sources) {
			unavailable = !stored;
			pending = false;
			return;
		}
		try {
			const result = (await loads.guestbook(nodeFor('guestbook', settings, host.did), sources)) as
				Reply[] | undefined;
			if (result?.length) fresh = result;
			unavailable = !result && !stored;
		} catch (e) {
			unavailable = !stored;
			console.error('Failed to load guestbook replies', e);
		}
		pending = false;
	});

	// New replies wait for a visitor who is reading one or has paged on, so nothing moves
	// under them. They arrive once the book is back at its first page.
	$effect(() => {
		if (!fresh || reading || paged) return;
		replies = fresh;
		fresh = undefined;
	});
</script>

{#snippet reply()}
	{@const label = 'Reply on Bluesky'}
	{#if href}
		<Button
			{href}
			size="sm"
			target="_blank"
			rel="noopener noreferrer"
			class="reply-link"
			title={label}
		>
			<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
				<path d={siBluesky.path} />
			</svg>
			<span class="label">{label}</span>
		</Button>
	{/if}
{/snippet}

<div
	class={['guestbook', auto && 'auto', !posts.length && 'blank', settings.label && 'pt-8']}
	style={cellStyle({
		'--r1': rows[0],
		'--r2': rows[1],
		'--r3': rows[2],
		'--n1': fill[0],
		'--n2': fill[1],
		'--n3': fill[2]
	})}
>
	{#if posts.length}
		<div class="top">
			<span class="count text-base-500 dark:text-base-400 accent:text-accent-950/70">{count}</span>
			{@render reply()}
		</div>
		<div
			class="list"
			onscrollcapture={(event) => (paged = Math.abs((event.target as HTMLElement).scrollLeft) > 8)}
		>
			<Pager label="Guestbook replies">
				{#each posts as post, index (post.uri)}
					<div
						class={[
							'reply',
							index % (rows[1] * 2) === 0 && 'p2',
							index % (rows[2] * 3) === 0 && 'p3'
						]}
						role="listitem"
					>
						<Entry {post} read={(post, trigger) => (reading = { post, trigger })} />
					</div>
				{/each}
			</Pager>
		</div>
	{:else if editing && !replies.length && (!settings.uri || stored || (!pending && !unavailable))}
		<div class="min-h-0 flex-1" class:min-h-36={auto}>
			<AppExample hint={settings.uri ? 'No replies yet' : 'Choose a Bluesky post'}>
				<div class="absolute inset-0 flex items-center justify-center gap-2 text-left text-sm">
					<img alt="" src="/home/corgi.webp" class="size-8 shrink-0 rounded-full object-cover" />
					<div class="min-w-0">
						<strong>Sam</strong>
						<p class="line-clamp-2">Love your page!</p>
					</div>
				</div>
			</AppExample>
		</div>
	{:else if stored || (!pending && !unavailable)}
		<div class="empty">
			<p class="text-base-600 dark:text-base-300 accent:text-accent-950/80">
				{replies.length ? 'Replies unavailable' : 'No replies yet'}
			</p>
			{@render reply()}
		</div>
	{:else}
		<div class="empty">
			<LiveStatus {pending} loading="Loading replies…" unavailable="Replies unavailable" />
			{#if !pending}{@render reply()}{/if}
		</div>
	{/if}
</div>
{#if reading}
	{#key reading.post.uri}
		<PostReader post={reading.post} trigger={reading.trigger} close={() => (reading = undefined)} />
	{/key}
{/if}

<style>
	.guestbook {
		position: relative;
		--row: var(--guestbook-row, 5.75rem);
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
	}
	.top {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		min-width: 0;
		padding: 0.625rem 0.75rem 0.375rem 1rem;
	}
	.count {
		overflow: hidden;
		font-size: 0.75rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.guestbook :global(.reply-link) {
		flex: none;
		margin-left: auto;
	}
	.list {
		--pager-pad: 0 0.75rem;
		--fill: var(--n1);
		flex: 1;
		min-height: 0;
	}
	.list :global(.scroller) {
		--pager-rows: repeat(var(--room, 1), minmax(0, 1fr));
		align-content: start;
	}
	/* Fewer rows when the replies do not fill the room, so they spread over the columns. */
	@supports (grid-template-rows: repeat(min(2, 3), 1fr)) {
		.list :global(.scroller) {
			--pager-rows: repeat(min(var(--room, 1), var(--fill)), minmax(0, 8.5rem));
		}
	}
	.reply {
		position: relative;
		min-width: 0;
		min-height: 0;
		padding: var(--guestbook-gap, 0);
		/* A hairline above each reply and, in a page of several columns, before it. Both are
		   drawn inside the reply, so a page never shows its neighbour's. */
		--rule: var(--guestbook-rule, color-mix(in srgb, currentColor 10%, transparent));
		box-shadow:
			inset 0 1px 0 0 var(--rule),
			inset var(--rule-before, 0) 0 0 0 var(--rule);
	}
	/* The first reply of a page of several columns reserves the whole page, so the last page is
	   never a half step. */
	.reply::after {
		position: absolute;
		top: 0;
		left: 0;
		width: 100cqw;
		height: 1px;
		pointer-events: none;
	}
	.empty {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.625rem;
		align-items: center;
		justify-content: center;
		min-height: 0;
		padding: 0.75rem;
		font-size: 0.875rem;
		text-align: center;
	}
	.empty :global([role='status']) {
		height: auto;
	}
	.empty :global(.reply-link) {
		margin-left: 0;
	}

	/* In its own section the book is as tall as its replies need, up to four rows a page. The
	   rows and where a page starts come from the reply count, not from the room (so these
	   outrank the rules by size below). */
	.auto {
		--rows: var(--r1);
		height: calc(3.5rem + var(--rows) * var(--row));
	}
	.auto.blank {
		height: auto;
		min-height: 9rem;
	}
	.auto .list :global(.scroller) {
		--pager-rows: repeat(var(--rows), minmax(0, 1fr));
	}
	.auto .list .reply::after {
		content: none;
	}
	@container card (width >= 36rem) {
		.auto {
			--rows: var(--r2);
		}
		.auto .list .reply {
			--pager-snap: none;
		}
		.auto .list .reply.p2 {
			--pager-snap: start;
		}
		.auto .list .reply.p2::after {
			content: '';
		}
	}
	@container card (width >= 60rem) {
		.auto {
			--rows: var(--r3);
		}
		.auto .list .reply.p2 {
			--pager-snap: none;
		}
		.auto .list .reply.p2::after {
			content: none;
		}
		.auto .list .reply.p3 {
			--pager-snap: start;
		}
		.auto .list .reply.p3::after {
			content: '';
		}
	}

	/* Several columns: a rule before each, except a page's first (clipped at the edge). */
	@container card (width >= 36rem) {
		.list {
			clip-path: inset(0 0 0 1px);
		}
		.reply {
			--rule-before: 1px;
		}
	}

	/* Narrow cards keep the action and drop the count. */
	@container card (width < 14rem) {
		.count {
			display: none;
		}
	}
	/* A short card has no line to spare: the action sits in the corner of the first reply,
	   labeled while there is width for it. */
	@container card (height < 8rem) {
		.guestbook {
			--guestbook-head-inset: 8.5rem;
		}
		.top {
			position: absolute;
			top: 0.375rem;
			right: 0.375rem;
			z-index: 1;
			padding: 0;
		}
		.count {
			display: none;
		}
		.list {
			--pager-pad: 0 1.125rem;
		}
		.empty {
			gap: 0.375rem;
			padding: 0.375rem;
			font-size: 0.75rem;
			line-height: 1rem;
		}
	}
	@container card (height < 8rem) and (width < 20rem) {
		.guestbook {
			--guestbook-head-inset: 1.75rem;
		}
		.guestbook :global(.reply-link) {
			min-width: 1.5rem;
			min-height: 1.5rem;
			padding: 0;
		}
		.label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	/* A tiny card: one reply, and the action beside the page count under it. */
	@container card (height < 8rem) and (width < 9rem) {
		.guestbook {
			--guestbook-head-inset: 0;
		}
		.top {
			top: auto;
			bottom: 0.25rem;
		}
		.list {
			--pager-pad: 0 1.75rem;
		}
		.list :global(.status) {
			left: 0.375rem;
			gap: 0.125rem;
			padding-inline: 0.1875rem;
			translate: none;
		}
		.list :global(.dot) {
			width: 0.1875rem;
			height: 0.1875rem;
		}
	}

	/* Rows by the room there is: two short ones as soon as they fit, then one for every 5.5rem. */
	@container pager (height >= 8.5rem) {
		.list :global(.scroller) {
			--room: 2;
		}
	}
	@container pager (height >= 16.5rem) {
		.list :global(.scroller) {
			--room: 3;
		}
	}
	@container pager (height >= 22rem) {
		.list :global(.scroller) {
			--room: 4;
		}
	}
	@container pager (height >= 27.5rem) {
		.list :global(.scroller) {
			--room: 5;
		}
	}
	@container pager (height >= 33rem) {
		.list :global(.scroller) {
			--room: 6;
		}
	}

	/* Columns by width. A swipe stops at the first reply of a page only: every (columns × rows)th. */
	@container pager (width >= 36rem) {
		.list :global(.scroller) {
			--pager-cols: 2;
			--fill: var(--n2);
		}
		.reply {
			--pager-snap: none;
		}
	}
	@container pager (width >= 60rem) {
		.list :global(.scroller) {
			--pager-cols: 3;
			--fill: var(--n3);
		}
	}
	@container pager (36rem <= width < 60rem) and (height < 8.5rem) {
		.reply:nth-child(2n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(2n + 1)::after {
			content: '';
		}
	}
	@container pager (36rem <= width < 60rem) and (8.5rem <= height < 16.5rem) {
		.reply:nth-child(4n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(4n + 1)::after {
			content: '';
		}
	}
	@container pager (36rem <= width < 60rem) and (16.5rem <= height < 22rem) {
		.reply:nth-child(6n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(6n + 1)::after {
			content: '';
		}
	}
	@container pager (36rem <= width < 60rem) and (22rem <= height < 27.5rem) {
		.reply:nth-child(8n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(8n + 1)::after {
			content: '';
		}
	}
	@container pager (36rem <= width < 60rem) and (27.5rem <= height < 33rem) {
		.reply:nth-child(10n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(10n + 1)::after {
			content: '';
		}
	}
	@container pager (36rem <= width < 60rem) and (height >= 33rem) {
		.reply:nth-child(12n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(12n + 1)::after {
			content: '';
		}
	}
	@container pager (width >= 60rem) and (height < 8.5rem) {
		.reply:nth-child(3n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(3n + 1)::after {
			content: '';
		}
	}
	@container pager (width >= 60rem) and (8.5rem <= height < 16.5rem) {
		.reply:nth-child(6n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(6n + 1)::after {
			content: '';
		}
	}
	@container pager (width >= 60rem) and (16.5rem <= height < 22rem) {
		.reply:nth-child(9n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(9n + 1)::after {
			content: '';
		}
	}
	@container pager (width >= 60rem) and (22rem <= height < 27.5rem) {
		.reply:nth-child(12n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(12n + 1)::after {
			content: '';
		}
	}
	@container pager (width >= 60rem) and (27.5rem <= height < 33rem) {
		.reply:nth-child(15n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(15n + 1)::after {
			content: '';
		}
	}
	@container pager (width >= 60rem) and (height >= 33rem) {
		.reply:nth-child(18n + 1) {
			--pager-snap: start;
		}
		.reply:nth-child(18n + 1)::after {
			content: '';
		}
	}
</style>
