<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { useNow } from '../event/clock.svelte.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import {
		EXAMPLE_WEEK,
		formatDistance,
		formatElevation,
		formatTotal,
		lastSevenDays,
		type Activity
	} from './activity.ts';
	import ClientLink from './ClientLink.svelte';

	// `data.loaded`: the owner's last activities, newest first. Which fall in the last 7 days is
	// decided by the visitor's clock and calendar, so the page's HTML is the same whenever it is
	// rendered and shows the totals once mounted.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const guest = host.did === 'did:example:atmo-guest';
	const settings = $derived(data?.settings ?? {});
	const units = $derived(settings.look === 'miles' ? 'mi' : 'km');
	const live = useLive(
		host,
		(sources) => loads.forMyWeek(nodeFor('forMyWeek', settings, host.did), sources),
		() => guest || !!data?.loaded
	);
	const activities = $derived((data?.loaded ?? live.value) as Activity[] | undefined);
	const example = $derived(editing && guest && !activities);
	const now = useNow(() => !editing);
	const week = $derived(
		now.value === undefined
			? undefined
			: example
				? lastSevenDays(EXAMPLE_WEEK(now.value), now.value)
				: activities && lastSevenDays(activities, now.value)
	);
	const byTime = $derived(!!week && !week.distance);
	const max = $derived(
		week ? Math.max(1, ...week.days.map((day) => (byTime ? day.time : day.distance))) : 1
	);
	const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'narrow' });
	const dayName = new Intl.DateTimeFormat('en-US', { weekday: 'long' });
</script>

<div class={['for-my', settings.label && 'pt-8']}>
	{#if week}
		<div class={['week', example && 'opacity-60']}>
			<p class="meta">Last 7 days</p>
			<p class="headline">
				{#if week.distance}
					{formatDistance(week.distance, units)}
				{:else if week.time}
					{formatTotal(week.time)}
				{:else}
					Rest week
				{/if}
			</p>
			<p class="stats">
				<span>{week.count} {week.count === 1 ? 'activity' : 'activities'}</span>
				{#if week.distance && week.time}<span>{formatTotal(week.time)}</span>{/if}
				{#if week.elevation}<span>↑ {formatElevation(week.elevation, units)}</span>{/if}
			</p>
			<ol class="bars" aria-label="By day">
				{#each week.days as day (day.start)}
					{@const value = byTime ? day.time : day.distance}
					<li>
						<span class="sr-only">
							{dayName.format(day.start)}: {day.count
								? byTime
									? formatTotal(day.time)
									: formatDistance(day.distance, units)
								: 'rest'}
						</span>
						<span class="track" aria-hidden="true">
							<span
								class="bar bg-accent-600 dark:bg-accent-400 accent:bg-current"
								style:height="{day.count ? Math.max(6, (100 * value) / max) : 0}%"
							></span>
						</span>
						<span class="day" aria-hidden="true">{weekday.format(day.start)}</span>
					</li>
				{/each}
			</ol>
		</div>
		{#if example}
			<p class="note">Sign in to show your week</p>
		{:else}
			<ClientLink activity={activities?.[0]} {editing} />
		{/if}
	{:else if guest && !editing}
		<p class="m-auto text-center text-sm opacity-75">No activities yet</p>
	{:else}
		<LiveStatus
			pending={live.pending || (!!activities && now.value === undefined)}
			loading="Loading activities…"
			unavailable="Activities unavailable"
		/>
	{/if}
</div>

<style>
	.for-my {
		position: relative;
		display: flex;
		height: 100%;
		container: for-my-week / size;
	}
	.week {
		display: grid;
		grid-template:
			'meta' auto
			'headline' auto
			'stats' auto
			'bars' minmax(0, 1fr)
			/ minmax(0, 1fr);
		row-gap: 0.15rem;
		width: 100%;
		min-width: 0;
		padding: var(--inset, 1rem);
	}
	.meta {
		grid-area: meta;
	}
	.headline {
		grid-area: headline;
	}
	.stats {
		grid-area: stats;
	}
	.meta {
		font-size: 0.8rem;
		opacity: 0.75;
		/* Room for the app's logo in the corner. */
		padding-right: 1.5rem;
	}
	.headline {
		font-family: var(--theme-font-heading, inherit);
		font-size: clamp(1.5rem, 12cqw, 3rem);
		font-weight: 700;
		line-height: 1.05;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.02em;
		white-space: nowrap;
	}
	.stats {
		display: flex;
		flex-wrap: wrap;
		column-gap: 0.75rem;
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		opacity: 0.8;
	}
	.bars {
		grid-area: bars;
		display: flex;
		min-height: 0;
		gap: clamp(3px, 2cqw, 10px);
		margin-top: 0.6rem;
	}
	.bars li {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
	}
	.track {
		display: flex;
		align-items: end;
		flex: 1;
		width: 100%;
		min-height: 0.5rem;
		border-radius: 4px;
		background: color-mix(in srgb, currentColor 8%, transparent);
	}
	.bar {
		width: 100%;
		border-radius: inherit;
	}
	.day {
		font-size: 0.7rem;
		opacity: 0.6;
	}
	.note {
		position: absolute;
		inset: auto 0 0.25rem;
		text-align: center;
		font-size: 0.75rem;
	}
	@container for-my-week (height < 150px) {
		.bars {
			display: none;
		}
	}
	/* Wide cards: the days beside the totals. */
	@container for-my-week (aspect-ratio > 1.6) and (height >= 110px) {
		.week {
			grid-template:
				'meta bars' auto
				'headline bars' auto
				'stats bars' auto
				'. bars' minmax(0, 1fr)
				/ minmax(0, 1fr) 50%;
			column-gap: 1.25rem;
		}
		.bars {
			display: flex;
			/* Below the app's logo. */
			margin-top: 1.5rem;
		}
	}
	@container for-my-week (height < 100px) {
		.stats {
			display: none;
		}
	}
</style>
