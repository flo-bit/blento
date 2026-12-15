<script lang="ts">
	import { ratingLabel } from '@atmo-dev/kit/watch-data';
	import Pager from '../fit/Pager.svelte';
	import Poster from './Poster.svelte';
	import type { Review } from './review.ts';

	// Posters in pages of whole posters: one in a tiny card, a row in a wide one, rows in a tall
	// one. The columns follow the card's shape in CSS, so the served HTML is already laid out.
	let {
		reviews,
		read
	}: { reviews: Review[]; read: (review: Review, trigger: HTMLElement) => void } = $props();
</script>

<div class="shelf">
	<Pager label="Reviews">
		{#each reviews as review (review.uri)}
			<div class="slot" role="listitem">
				<button
					type="button"
					class="focus-visible:outline-accent-500 cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-2"
					aria-haspopup="dialog"
					aria-label={`Read the review of ${review.title || 'this title'}${review.rating ? `, ${ratingLabel(review.rating)}` : ''}${review.spoilers ? ', contains spoilers' : ''}`}
					onclick={(event) => read(review, event.currentTarget)}
				>
					<Poster {review} />
				</button>
			</div>
		{/each}
	</Pager>
</div>

<style>
	.shelf {
		--pager-cols: 1;
		--pager-rows: repeat(auto-fill, minmax(8.5rem, 1fr));
		--pager-pad: 0.625rem;
		width: 100%;
		height: 100%;
	}
	.slot {
		container-type: size;
		display: grid;
		place-items: center;
		min-width: 0;
		min-height: 0;
		padding: 0.3125rem;
	}
	.slot button {
		width: min(100cqw, 66.66cqh);
	}
	/* About one column per poster width of the card's shape. */
	@container pager (aspect-ratio >= 1) {
		.shelf :global(.scroller) {
			--pager-cols: 2;
		}
	}
	@container pager (aspect-ratio >= 1.7) {
		.shelf :global(.scroller) {
			--pager-cols: 3;
		}
	}
	@container pager (aspect-ratio >= 2.4) {
		.shelf :global(.scroller) {
			--pager-cols: 4;
		}
	}
	@container pager (aspect-ratio >= 3.1) {
		.shelf :global(.scroller) {
			--pager-cols: 5;
		}
	}
	@container pager (aspect-ratio >= 3.8) {
		.shelf :global(.scroller) {
			--pager-cols: 6;
		}
	}
	/* A tall card with room for wide posters keeps two columns. */
	@container pager (aspect-ratio < 1) and (width >= 20rem) {
		.shelf :global(.scroller) {
			--pager-cols: 2;
		}
	}
	@container pager (width >= 30rem) and (height >= 24rem) {
		.shelf :global(.scroller) {
			--pager-rows: repeat(auto-fill, minmax(11rem, 1fr));
		}
	}
</style>
