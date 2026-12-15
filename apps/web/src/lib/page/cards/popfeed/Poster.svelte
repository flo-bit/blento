<script lang="ts">
	import { safeSrc } from '../../safe.ts';
	import { PosterPlaceholder, Rating } from '@atmo-dev/kit/watch';
	import type { Review } from './review.ts';

	// One poster, uncropped at 2:3, with the author's rating over its bottom edge. A missing or
	// broken picture falls back to Kit's typeset placeholder, and keeps the rating.
	let { review, rating = true }: { review: Review; rating?: boolean } = $props();
	let failed = $state<string>();
</script>

<span class="poster">
	{#if review.poster && failed !== review.poster}
		<img
			src={safeSrc(review.poster)}
			alt=""
			loading="lazy"
			draggable="false"
			onerror={() => (failed = review.poster)}
		/>
	{:else}
		<PosterPlaceholder title={review.title || 'Untitled'} year={review.year} class="size-full" />
	{/if}
	{#if rating && review.rating > 0}
		<span class="stars"><Rating rating={review.rating} size="size-3.5" /></span>
	{/if}
</span>

<style>
	.poster {
		position: relative;
		display: block;
		aspect-ratio: 2 / 3;
		overflow: hidden;
		border-radius: 6px;
		background: color-mix(in srgb, currentColor 10%, transparent);
		box-shadow: 0 2px 6px rgb(0 0 0 / 0.14);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.stars {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		justify-content: center;
		padding: 1.25rem 0.25rem 0.3125rem;
		background: linear-gradient(transparent, rgb(0 0 0 / 0.78));
	}
</style>
