<script lang="ts" module>
	export interface Article {
		href: string;
		title: string;
		description?: string;
		date?: string;
		image?: string;
	}
</script>

<script lang="ts">
	import { safeHref, safeSrc } from '../../safe.ts';
	import Pager from '../fit/Pager.svelte';
	import DateTime from '../publication-list/DateTime.svelte';

	// Articles as pages of whole entries, each a link to the original. Index (also Auto) is a
	// list of titles and dates that grows a summary line where rows are tall; Feature sets one
	// story a page in a serif headline; Magazine sets two side by side in a wide card.
	let {
		entries,
		look = 'auto',
		name,
		summaries = true
	}: {
		entries: Article[];
		look?: string;
		/** The publication or feed, when the card names it. */
		name?: string;
		summaries?: boolean;
	} = $props();
	const style = $derived(look === 'feature' || look === 'magazine' ? look : 'index');
	const time = (value: string | undefined) => {
		const date = value ? new Date(value) : undefined;
		return date && !Number.isNaN(date.getTime()) ? date : undefined;
	};
</script>

<div class={['articles', style]}>
	<Pager label={name || 'Articles'}>
		{#each entries as entry, i (`${i}:${entry.href}`)}
			{@const date = time(entry.date)}
			{@const image = style === 'index' ? undefined : safeSrc(entry.image)}
			<div class="entry" role="listitem">
				<a
					class="focus-visible:outline-accent-500 focus-visible:outline-2 focus-visible:-outline-offset-4"
					href={safeHref(entry.href)}
					target="_blank"
					rel="noopener noreferrer"
				>
					{#if image}<img alt="" src={safeSrc(image)} loading="lazy" />{/if}
					<span class="copy">
						{#if name && style !== 'index'}<em>{name}</em>{/if}
						<b>{entry.title || 'Untitled'}</b>
						{#if summaries && entry.description}<span class="dek">{entry.description}</span>{/if}
						{#if date}<span class="byline"><DateTime {date} /></span>{/if}
					</span>
				</a>
			</div>
		{/each}
	</Pager>
</div>

<style>
	.articles {
		width: 100%;
		height: 100%;
	}
	.entry {
		container: entry / size;
		min-width: 0;
		min-height: 0;
	}
	a {
		display: flex;
		flex-direction: column;
		height: 100%;
		overflow: hidden;
		color: inherit;
		text-decoration: none;
	}
	a:hover b {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.14em;
	}
	.copy {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: start;
		justify-content: center;
		min-width: 0;
	}
	b,
	.dek {
		display: -webkit-box;
		overflow: hidden;
		overflow-wrap: anywhere;
		text-wrap: pretty;
		-webkit-box-orient: vertical;
	}
	.byline {
		font-size: 0.75rem;
		line-height: 1.2;
		white-space: nowrap;
		opacity: 0.72;
	}
	.dek {
		font-size: 0.875rem;
		line-height: 1.4;
		opacity: 0.85;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	/* Index: rows of a title, its date and, where a row is tall, a line of summary. */
	.index {
		--pager-row: 4.5rem;
		--pager-pad: 0.5rem;
	}
	.index .copy {
		gap: 0.25rem;
		padding: 0.375rem 1.125rem;
	}
	.index .entry + .entry {
		box-shadow: 0 -1px 0 0 color-mix(in srgb, currentColor 9%, transparent);
	}
	.index b {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.25;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.index .dek {
		display: none;
		-webkit-line-clamp: 1;
		line-clamp: 1;
	}
	.index .byline {
		order: -1;
	}
	@container entry (height >= 6.25rem) {
		.index .dek {
			display: -webkit-box;
		}
	}
	@container entry (height >= 8rem) {
		.index .dek {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}
	@container entry (width < 12rem) {
		.index .copy {
			padding-inline: 0.75rem;
		}
		.index b {
			font-size: 0.875rem;
		}
	}
	@container pager (height >= 20rem) {
		.index :global(.scroller) {
			--pager-row: 6.5rem;
		}
	}

	/* Feature and Magazine: one story, a headline in serif, its picture when it has one. */
	.feature,
	.magazine {
		--pager-rows: minmax(0, 1fr);
	}
	:is(.feature, .magazine) img {
		flex: none;
		width: 100%;
		height: 46%;
		object-fit: cover;
	}
	:is(.feature, .magazine) .copy {
		gap: clamp(0.4375rem, 2.4cqmin, 0.875rem);
		padding: clamp(0.875rem, 5cqmin, 1.625rem);
		padding-bottom: max(1.25rem, 5cqmin);
	}
	:is(.feature, .magazine) b {
		font:
			normal clamp(1.375rem, 10cqmin, 2.875rem) / 1.01 Georgia,
			serif;
		letter-spacing: -0.045em;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}
	em {
		font:
			italic bold 1rem/1.1 Georgia,
			serif;
		letter-spacing: -0.04em;
	}
	@container entry (height < 350px) or (width < 300px) {
		:is(.feature, .magazine) .dek {
			display: none;
		}
	}
	@container entry (height < 260px) {
		:is(.feature, .magazine) img {
			display: none;
		}
		:is(.feature, .magazine) b {
			font-size: clamp(1.3125rem, 7cqw, 1.9375rem);
		}
	}
	@container entry (width >= 300px) and (height < 260px) {
		:is(.feature, .magazine) a {
			flex-direction: row;
		}
		:is(.feature, .magazine) img {
			display: block;
			width: 32%;
			height: 100%;
		}
		:is(.feature, .magazine) b {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}
	@container entry (height < 140px) {
		:is(.feature, .magazine) b {
			font-size: 1.3125rem;
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
		:is(.feature, .magazine) .copy {
			gap: 0.25rem;
			padding-block: 0.5rem 0.9375rem;
		}
	}
	@container entry (height < 96px) {
		em {
			display: none;
		}
	}
	@container entry (height >= 260px) and (height < 350px) {
		:is(.feature, .magazine) b {
			font-size: clamp(1.3125rem, 8cqw, 1.875rem);
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}
	@container entry (height >= 350px) and (width >= 300px) {
		:is(.feature, .magazine) img {
			height: 42%;
		}
		:is(.feature, .magazine) img + .copy b {
			font-size: clamp(1.625rem, 8.5cqw, 2.25rem);
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
	}
	@container pager (width >= 34rem) {
		.magazine :global(.scroller) {
			--pager-cols: 2;
		}
		.magazine .entry:nth-child(even) {
			--pager-snap: none;
			border-inline-start: 1px solid color-mix(in srgb, currentColor 14%, transparent);
		}
	}
</style>
