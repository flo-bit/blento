<script lang="ts">
	import { safeSrc } from '../../safe.ts';
	import { Rating } from '@atmo-dev/kit/watch';
	import type { Media } from './media.ts';
	import Poster from './Poster.svelte';
	import { reviewDay, type Review } from './review.ts';

	// One review, the author's words first. `featured` sets the poster beside them, `compact`
	// leaves the picture out, `cinematic` fills the card with a still: the catalog's backdrop and
	// title wordmark when the page has them, else the record's own backdrop. Spoilers never
	// reach the card: a marked review shows a notice instead of its text.
	let {
		review,
		look,
		media,
		read
	}: {
		review: Review;
		look: 'featured' | 'compact' | 'cinematic';
		media?: Media;
		read: (review: Review, trigger: HTMLElement) => void;
	} = $props();
	const scene = $derived(
		look === 'cinematic' ? (media?.backdrop?.url ?? review.backdrop) : undefined
	);
	const logo = $derived(scene ? media?.logo : undefined);
	const title = $derived(review.title || media?.title || 'Untitled');
	const year = $derived(review.year ?? (media?.year ? String(media.year) : undefined));
	const excerpt = $derived(review.text.split('\n')[0]);
	let failed = $state(false);
</script>

<div class="single">
	<button
		type="button"
		class={[
			'review focus-visible:outline-accent-500 focus-visible:outline-2 focus-visible:-outline-offset-4',
			scene && !failed && 'cinema',
			(look === 'compact' || (!review.poster && !scene)) && 'plain'
		]}
		aria-haspopup="dialog"
		aria-label={`Read the review of ${title}`}
		onclick={(event) => read(review, event.currentTarget)}
	>
		{#if scene && !failed}
			<img
				class="scene"
				src={safeSrc(scene)}
				alt=""
				loading="lazy"
				onerror={() => (failed = true)}
			/>
		{:else if look !== 'compact' && review.poster}
			<span class="print"><Poster {review} rating={false} /></span>
		{/if}
		<span class="copy">
			{#if logo}
				<img
					class="wordmark"
					src={safeSrc(logo.url)}
					alt={title}
					width={logo.width}
					height={logo.height}
					loading="lazy"
				/>
			{:else}
				<span class="title">
					<strong>{title}</strong>{#if year}&nbsp;<span>{year}</span>{/if}
				</span>
			{/if}
			<span class="meta">
				{#if review.rating}<Rating rating={review.rating} size="size-3.5" />{/if}
				{#if review.at}<span>{reviewDay(review.at)}</span>{/if}
			</span>
			{#if review.spoilers}
				<span class="warning">Contains spoilers</span>
			{:else if excerpt}
				<span class="excerpt">{excerpt}</span>
			{/if}
		</span>
	</button>
</div>

<style>
	.single {
		container: film / size;
		height: 100%;
	}
	.review {
		position: relative;
		isolation: isolate;
		display: flex;
		gap: 1rem;
		align-items: center;
		width: 100%;
		height: 100%;
		padding: 1rem;
		border-radius: inherit;
		text-align: left;
		cursor: pointer;
	}
	.print {
		flex: none;
		width: min(31cqw, calc(66cqh - 1.375rem));
	}
	.copy {
		display: block;
		min-width: 0;
	}
	.title {
		display: -webkit-box;
		overflow: hidden;
		font-size: 1.125rem;
		line-height: 1.375rem;
		letter-spacing: -0.025em;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.title span,
	.meta > span {
		font-size: 0.75rem;
		font-weight: 400;
		letter-spacing: normal;
		white-space: nowrap;
		opacity: 0.65;
	}
	.meta {
		display: flex;
		gap: 0.625rem;
		align-items: center;
		margin-top: 0.25rem;
		line-height: 1rem;
	}
	.excerpt,
	.warning {
		display: -webkit-box;
		margin-top: 0.75rem;
		overflow: hidden;
		overflow-wrap: anywhere;
		font:
			1rem/1.28 Georgia,
			serif;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: var(--lines, 4);
		line-clamp: var(--lines, 4);
	}
	.warning {
		font-family: inherit;
		font-size: 0.875rem;
		font-weight: 500;
		line-height: 1.25rem;
	}
	@container film (width < 245px) {
		.review {
			flex-direction: column;
			gap: 0.875rem;
			align-items: start;
			justify-content: center;
		}
		.print {
			align-self: center;
			width: min(100%, 28cqh);
		}
		.title {
			font-size: 1.0625rem;
			line-height: 1.25rem;
		}
		.excerpt {
			--lines: 3;
			margin-top: 0.625rem;
			font-size: 0.9375rem;
		}
	}
	@container film (height < 280px) and (width < 245px) {
		.print,
		.title span {
			display: none;
		}
		.excerpt {
			font-size: 1.0625rem;
		}
		.plain .excerpt {
			font-size: 0.9375rem;
		}
	}
	@container film (width < 155px) {
		.review {
			padding: 0.75rem;
		}
		.meta > span {
			display: none;
		}
		.plain .excerpt {
			--lines: 2;
		}
	}
	@container film (height < 170px) and (width >= 245px) {
		.excerpt {
			--lines: 3;
		}
	}
	@container film (height < 150px) and (width >= 245px) {
		.excerpt {
			--lines: 2;
		}
		.title span {
			display: none;
		}
	}
	@container film (height >= 340px) and (width < 245px) {
		.excerpt {
			--lines: 5;
		}
	}
	@container film (height >= 380px) {
		.excerpt {
			--lines: 6;
		}
	}
	@container film (width >= 320px) and (height >= 320px) {
		.plain .excerpt {
			font-size: clamp(1.0625rem, 5cqw, 1.5rem);
		}
		.plain .title {
			font-size: 1.25rem;
			line-height: 1.5rem;
		}
	}
	.cinema {
		align-items: end;
		padding: clamp(1rem, 6cqw, 1.75rem);
		background: #151314;
		color: white;
	}
	.scene {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 78%;
		object-fit: cover;
		object-position: center 30%;
		mask-image: linear-gradient(black 32%, transparent 96%);
	}
	.wordmark {
		display: block;
		width: auto;
		max-width: min(100%, 60cqw);
		height: auto;
		max-height: clamp(2rem, 22cqh, 4.5rem);
		object-fit: contain;
		object-position: left bottom;
		filter: drop-shadow(0 1px 6px rgb(0 0 0 / 0.5));
	}
	.cinema .title {
		font-size: clamp(1.25rem, 7cqw, 2rem);
		line-height: 1.15;
	}
	.cinema .title span {
		font-size: 0.875rem;
		opacity: 0.8;
	}
	.cinema .meta {
		margin-top: 0.4375rem;
	}
	.cinema .meta > span {
		opacity: 0.85;
	}
	.cinema .excerpt {
		--lines: 3;
		font-size: clamp(1rem, 5.25cqw, 1.4375rem);
		line-height: 1.3;
		text-wrap: pretty;
	}
	@container film (height < 200px) {
		.cinema .excerpt {
			--lines: 1;
			margin-top: 0.375rem;
		}
		.cinema .wordmark {
			max-height: 1.75rem;
		}
	}
</style>
