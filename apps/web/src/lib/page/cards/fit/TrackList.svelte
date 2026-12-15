<script lang="ts">
	import RelativeTime from '../../components/RelativeTime.svelte';
	import { safeHref } from '../../safe.ts';
	import Art from '../music/Art.svelte';
	import Pager from './Pager.svelte';
	import type { FitTrack } from './types.ts';

	// Recent tracks, as on the teal.fm card, in pages: each page holds as many whole rows as the
	// card has room for, and the rows stretch to fill it.
	let {
		tracks,
		label = 'Recent tracks',
		live = false
	}: {
		tracks: FitTrack[];
		label?: string;
		/** The first track is playing now. */ live?: boolean;
	} = $props();
	const muted = 'text-base-500 dark:text-base-400 accent:text-accent-950/70';
</script>

{#snippet row(track: FitTrack)}
	<Art url={track.art} class="art rounded-lg" />
	<span class="name text-accent-500 accent:text-accent-950">{track.name}</span>
	<span class="artist">{track.artist}</span>
	{#if live && track === tracks[0]}
		<span class={['when', muted]}>Now</span>
	{:else if track.playedAt}
		<span class={['when', muted]}><RelativeTime date={track.playedAt} locale="en-US" /></span>
	{/if}
{/snippet}

<div class="tracks">
	<Pager {label}>
		{#each tracks as track (track.key)}
			<div class="item" role="listitem">
				{#if track.href}
					<a
						class="row focus-visible:outline-accent-500 focus-visible:outline-2 focus-visible:-outline-offset-2"
						href={safeHref(track.href)}
						target="_blank"
						rel="noopener noreferrer"
					>
						{@render row(track)}
					</a>
				{:else}
					<div class="row">{@render row(track)}</div>
				{/if}
			</div>
		{/each}
	</Pager>
</div>

<style>
	.tracks {
		--pager-row: 3rem;
		--pager-pad: 0.5rem 1rem;
		width: 100%;
		height: 100%;
	}
	.item {
		display: flex;
		min-width: 0;
	}
	.row {
		display: grid;
		flex: 1;
		grid-template: 'art name when' auto 'art artist artist' auto / auto minmax(0, 1fr) auto;
		column-gap: 0.75rem;
		align-content: center;
		align-items: center;
		min-width: 0;
		padding-inline: 1rem;
		color: inherit;
		text-decoration: none;
	}
	.row :global(.art) {
		grid-area: art;
		width: 2.5rem;
		height: 2.5rem;
	}
	.name,
	.artist {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name {
		grid-area: name;
		font-weight: 600;
		line-height: 1.375rem;
	}
	.artist {
		grid-area: artist;
		font-size: 0.75rem;
		line-height: 1.125rem;
	}
	.when {
		grid-area: when;
		font-size: 0.75rem;
	}

	/* Narrow: no room for the time. */
	@container pager (width < 14rem) {
		.row {
			column-gap: 0.5rem;
			padding-inline: 0.75rem;
		}
		.when {
			display: none;
		}
		.name {
			grid-column: name / when;
			font-size: 0.875rem;
		}
	}
	/* Wide: a row is one line. */
	@container pager (width >= 36rem) {
		.row {
			grid-template: 'art name artist when' auto / auto minmax(0, 1fr) minmax(0, 1fr) 3rem;
			padding-inline: 1.25rem;
		}
		.artist {
			font-size: 0.875rem;
		}
		.when {
			text-align: right;
		}
	}
</style>
