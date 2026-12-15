<script lang="ts">
	import { siBluesky } from 'simple-icons';
	import { safeHref } from '../../safe.ts';
	import Pager from './Pager.svelte';
	import PostCard from './PostCard.svelte';
	import type { FitPost, ReadPost } from './types.ts';

	// A feed as pages of post cards: one post a page in a small card, a row or a mosaic of posts
	// in a larger one. Each tile is a `PostCard`, so every post fits its tile whatever its length.
	// The feed ends in a link to the rest instead of loading more as it scrolls.
	let {
		posts,
		read,
		more,
		owner
	}: {
		posts: FitPost[];
		read: ReadPost;
		/** Where the rest of the feed is: the profile on Bluesky. */
		more?: string;
		/** The DID or handle whose feed this is: their own posts need no byline, reposts do. */
		owner?: string;
	} = $props();
</script>

<div class="feed">
	<Pager label="Posts">
		{#each posts as post (post.uri)}
			<div class="tile" role="listitem">
				<PostCard
					{post}
					{read}
					showAuthor={post.author.did !== owner && post.author.handle !== owner}
				/>
			</div>
		{/each}
		{#if more}
			<div class="tile" role="listitem">
				<a
					class="more focus-visible:outline-accent-500 focus-visible:outline-2 focus-visible:-outline-offset-2"
					href={safeHref(more)}
					target="_blank"
					rel="noopener noreferrer"
				>
					<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
						<path d={siBluesky.path} />
					</svg>
					<span>More on Bluesky</span>
				</a>
			</div>
		{/if}
	</Pager>
</div>

<style>
	.feed {
		--pager-rows: minmax(0, 1fr);
		width: 100%;
		height: 100%;
	}
	.tile {
		position: relative;
		min-width: 0;
		min-height: 0;
		/* A hairline to the next tile; the page's last column and row lose theirs past the edge. */
		box-shadow:
			1px 0 0 0 color-mix(in srgb, currentColor 12%, transparent),
			0 1px 0 0 color-mix(in srgb, currentColor 12%, transparent);
	}
	/* The first tile of a page is where a swipe stops (set by size, below). It also reserves a
	   full page, so the last page is never a half step. */
	.tile {
		--pager-snap: none;
	}
	.tile::before {
		position: absolute;
		top: 0;
		left: 0;
		width: 100cqw;
		height: 1px;
		pointer-events: none;
	}

	.more {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		padding: 0.75rem;
		color: inherit;
		font-size: 0.875rem;
		font-weight: 500;
		text-align: center;
		text-decoration: none;
	}
	.more svg {
		width: 1.25rem;
		height: 1.25rem;
		opacity: 0.6;
	}

	/* A single swipe always moves the whole feed, never an individual gallery. Stack two
	   posts in a tall column, or place up to three side by side in landscape. */
	@container pager (width < 30rem) and (height < 28rem) {
		.tile {
			--pager-snap: start;
		}
		.tile::before {
			content: '';
		}
	}
	@container pager (width < 30rem) and (height >= 28rem) {
		.feed :global(.scroller) {
			--pager-rows: repeat(2, minmax(0, 1fr));
		}
		.tile:nth-child(2n + 1) {
			--pager-snap: start;
		}
		.tile:nth-child(2n + 1)::before {
			content: '';
		}
	}
	@container pager (width >= 30rem) and ((width < 46rem) or (height >= 28rem)) {
		.feed :global(.scroller) {
			--pager-cols: 2;
		}
		.tile:nth-child(2n + 1) {
			--pager-snap: start;
		}
		.tile:nth-child(2n + 1)::before {
			content: '';
		}
	}
	@container pager (width >= 46rem) and (height < 28rem) {
		.feed :global(.scroller) {
			--pager-cols: 3;
		}
		.tile:nth-child(3n + 1) {
			--pager-snap: start;
		}
		.tile:nth-child(3n + 1)::before {
			content: '';
		}
	}
</style>
