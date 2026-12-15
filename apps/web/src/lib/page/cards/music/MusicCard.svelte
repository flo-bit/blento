<script lang="ts">
	import { Modal } from '@atmo-dev/kit';
	import RelativeTime from '../../components/RelativeTime.svelte';
	import { safeHref } from '../../safe.ts';
	import Pager from '../fit/Pager.svelte';
	import TrackList from '../fit/TrackList.svelte';
	import type { FitTrack } from '../fit/types.ts';
	import Art from './Art.svelte';

	// Recent plays in one of four looks. The list (also Auto) pages through whole rows, as the
	// card always listed them. Artwork and Vinyl show the newest play and open the history;
	// Shelf pages through covers. `live` is the caller's to decide: nothing here guesses it.
	let {
		tracks,
		look = 'auto',
		live = false,
		label = 'Recent plays'
	}: {
		tracks: FitTrack[];
		look?: string;
		/** The first track is playing now (a real status, or teal.fm's five-minute inference). */
		live?: boolean;
		label?: string;
	} = $props();
	const first = $derived(tracks[0]);
	let open = $state(false);
	let trigger = $state<HTMLElement>();
	const muted = 'text-base-600 dark:text-base-400';
</script>

{#snippet when(track: FitTrack, now: boolean)}
	{#if now}Now{:else if track.playedAt}<RelativeTime date={track.playedAt} locale="en-US" />{/if}
{/snippet}

{#if look === 'shelf'}
	<div class="shelf">
		<Pager {label}>
			{#each tracks as track (track.key)}
				<svelte:element
					this={track.href ? 'a' : 'div'}
					role="listitem"
					class="album focus-visible:outline-accent-500 focus-visible:outline-2 focus-visible:-outline-offset-2"
					href={safeHref(track.href)}
					target={track.href ? '_blank' : undefined}
					rel={track.href ? 'noopener noreferrer' : undefined}
				>
					<Art url={track.art} class="cover rounded-md" />
					<span class="copy"><b>{track.name}</b><span>{track.artist}</span></span>
				</svelte:element>
			{/each}
		</Pager>
	</div>
{:else if (look === 'artwork' || look === 'vinyl') && first}
	<div class="single">
		<button
			type="button"
			class={[
				'feature focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white',
				look === 'vinyl' && 'vinyl'
			]}
			aria-haspopup="dialog"
			aria-label={`${live ? 'Playing now' : 'Last played'}: ${first.name}${first.artist ? ` by ${first.artist}` : ''}. Show recent plays`}
			onclick={(event) => {
				trigger = event.currentTarget;
				open = true;
			}}
		>
			<Art url={first.art} class="wash" />
			{#if look === 'vinyl'}
				<span class="sleeve">
					<span class="record"></span>
					<Art url={first.art} class="jacket" />
				</span>
			{/if}
			<span class="meta">
				<span class="status">
					{#if live}
						<span class="levels" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
						Playing now
					{:else}
						Last played{#if first.playedAt}&nbsp;· <RelativeTime
								date={first.playedAt}
								locale="en-US"
							/>{/if}
					{/if}
				</span>
				<span class="copy"><b>{first.name}</b><span>{first.artist}</span></span>
			</span>
		</button>
	</div>
	{#if open}
		<Modal
			bind:open
			title={label}
			aria-describedby={undefined}
			class="max-w-md"
			onCloseAutoFocus={(event) => {
				event.preventDefault();
				trigger?.focus({ preventScroll: true });
			}}
		>
			<ol class="history">
				{#each tracks as track, index (track.key)}
					<li>
						<svelte:element
							this={track.href ? 'a' : 'div'}
							class="flex items-center gap-3 py-2 no-underline"
							href={safeHref(track.href)}
							target={track.href ? '_blank' : undefined}
							rel={track.href ? 'noopener noreferrer' : undefined}
						>
							<Art url={track.art} class="size-11 rounded-lg" />
							<span class="min-w-0 flex-1">
								<b class="block truncate font-semibold">{track.name}</b>
								<span class={['block truncate text-sm', muted]}>{track.artist}</span>
							</span>
							<span class={['shrink-0 text-xs', muted]}>
								{@render when(track, live && index === 0)}
							</span>
						</svelte:element>
					</li>
				{/each}
			</ol>
		</Modal>
	{/if}
{:else}
	<TrackList {tracks} {label} {live} />
{/if}

<style>
	.shelf {
		--pager-cols: 1;
		--pager-rows: repeat(auto-fill, minmax(8.5rem, 1fr));
		--pager-pad: 0.5rem;
		width: 100%;
		height: 100%;
	}
	.album {
		container-type: size;
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		align-items: center;
		justify-content: center;
		min-width: 0;
		min-height: 0;
		padding: 0.375rem;
		color: inherit;
		font-size: 0.75rem;
		line-height: 0.9375rem;
		text-decoration: none;
	}
	.album :global(.cover) {
		width: min(100cqw - 0.75rem, 100cqh - 3.125rem);
		aspect-ratio: 1;
		box-shadow: 0 2px 6px rgb(0 0 0 / 0.14);
	}
	.copy {
		display: block;
		width: 100%;
		min-width: 0;
	}
	.album .copy {
		width: min(100cqw - 0.75rem, 100cqh - 3.125rem);
	}
	.copy > * {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.copy b {
		font-weight: 600;
		letter-spacing: -0.02em;
	}
	.copy span {
		opacity: 0.72;
	}
	@container pager (aspect-ratio >= 1.2) {
		.shelf :global(.scroller) {
			--pager-cols: 2;
		}
	}
	@container pager (aspect-ratio >= 1.9) {
		.shelf :global(.scroller) {
			--pager-cols: 3;
		}
	}
	@container pager (aspect-ratio >= 2.8) {
		.shelf :global(.scroller) {
			--pager-cols: 4;
		}
	}
	@container pager (aspect-ratio >= 3.7) {
		.shelf :global(.scroller) {
			--pager-cols: 5;
		}
	}
	@container pager (aspect-ratio < 1.2) and (width >= 20rem) {
		.shelf :global(.scroller) {
			--pager-cols: 2;
		}
	}

	.single {
		container-type: size;
		height: 100%;
	}
	.feature {
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: end;
		width: 100%;
		height: 100%;
		padding: 0.875rem;
		overflow: hidden;
		border-radius: inherit;
		background: var(--color-base-800);
		color: white;
		text-align: left;
		cursor: pointer;
	}
	.feature :global(.wash),
	.feature::after {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
	}
	.feature::after {
		content: '';
		background: linear-gradient(transparent 25%, rgb(0 0 0 / 0.93));
	}
	.meta {
		display: flex;
		flex-direction: column;
		gap: 0.3125rem;
		width: 100%;
		min-width: 0;
	}
	.status {
		display: flex;
		gap: 0.375rem;
		align-items: center;
		font-size: 0.75rem;
		line-height: 1rem;
	}
	.feature .copy {
		line-height: 1.3;
	}
	.feature b {
		font-size: 1.0625rem;
		line-height: 1.2;
	}
	.feature .copy span {
		font-size: 0.875rem;
		opacity: 0.86;
	}
	.levels {
		display: flex;
		gap: 2px;
		align-items: center;
		height: 0.875rem;
	}
	i {
		display: block;
		width: 2px;
		height: 0.4375rem;
		border-radius: 4px;
		background: currentColor;
	}
	i:nth-child(2) {
		height: 0.875rem;
		animation-delay: -0.4s;
	}
	i:nth-child(3) {
		height: 0.625rem;
		animation-delay: -0.8s;
	}
	i:nth-child(4) {
		height: 0.375rem;
		animation-delay: -0.2s;
	}
	.vinyl {
		gap: clamp(0.75rem, 6cqh, 1.5rem);
		justify-content: center;
		text-align: center;
	}
	.vinyl .status {
		justify-content: center;
	}
	.vinyl :global(.wash) {
		filter: blur(24px);
		opacity: 0.95;
	}
	.vinyl::after {
		background: linear-gradient(rgb(0 0 0 / 0.2), rgb(0 0 0 / 0.66));
	}
	.sleeve {
		position: relative;
		flex: none;
		width: min(55cqw, calc(85cqh - 6.75rem));
		aspect-ratio: 1;
		translate: -18%;
	}
	.sleeve :global(.jacket) {
		position: absolute;
		inset: 0;
		border-radius: 3%;
		box-shadow: 0 4px 14px rgb(0 0 0 / 0.4);
	}
	.record {
		position: absolute;
		inset: 2%;
		right: -36%;
		left: 40%;
		border-radius: 50%;
		background:
			radial-gradient(circle, #111 2%, #ba6447 2% 20%, transparent 21%),
			repeating-radial-gradient(circle, rgb(0 0 0 / 0.27) 0 1px, transparent 1px 3px),
			conic-gradient(#101010, #555 14%, #161616 25%, #0b0b0b 45%, #555 64%, #141414 75%, #101010);
		box-shadow:
			0 3px 7px rgb(0 0 0 / 0.4),
			inset 0 0 0 2px #151515;
	}
	@media (prefers-reduced-motion: no-preference) {
		i {
			animation: pulse 0.65s ease-in-out infinite alternate;
		}
		.record {
			transition: translate 0.35s ease;
		}
		.feature:hover .record {
			translate: 6%;
		}
	}
	@keyframes pulse {
		from {
			scale: 1 0.35;
		}
		to {
			scale: 1 1.15;
		}
	}
	@container (width >= 280px) {
		.feature b {
			font-size: clamp(1.25rem, 6cqw, 1.75rem);
		}
		.feature .copy span {
			font-size: 1rem;
		}
		.meta {
			gap: 0.5rem;
		}
	}
	@container (aspect-ratio > 3/2) {
		.vinyl {
			flex-direction: row;
			gap: 5cqw;
			padding: 5cqw;
			text-align: left;
		}
		.vinyl .status {
			justify-content: start;
		}
		.sleeve {
			width: min(32cqw, 75cqh);
			margin-right: 12cqw;
			translate: 0;
		}
	}
	@container (height < 11rem) and (aspect-ratio <= 3/2) {
		.vinyl .sleeve {
			display: none;
		}
	}
</style>
