<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import {
		EXAMPLE_ACTIVITY,
		formatDate,
		formatDistance,
		formatDuration,
		formatElevation,
		formatPace,
		routePath,
		sportName,
		timeOf,
		type Activity
	} from './activity.ts';
	import ClientLink from './ClientLink.svelte';
	import SportIcon from './SportIcon.svelte';

	// `data.loaded`: the activity `load` read (null: none); read in the browser only when the
	// render had none. Units are the card's Look: Auto is metric.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const guest = host.did === 'did:example:atmo-guest';
	const settings = $derived(data?.settings ?? {});
	const units = $derived(settings.look === 'miles' ? 'mi' : 'km');
	const live = useLive(
		host,
		(sources) => loads.forMyActivity(nodeFor('forMyActivity', settings, host.did), sources),
		() => guest || data?.loaded !== undefined,
		() => String(settings.uri ?? '')
	);
	const record = $derived(
		(data?.loaded !== undefined ? data.loaded : live.value) as Activity | null | undefined
	);
	const example = $derived(editing && guest && !record);
	const activity = $derived(record ?? (example ? EXAMPLE_ACTIVITY : undefined));
	const official = $derived(activity?.officialTimeMs !== undefined);
	const time = $derived(activity && timeOf(activity));
	const pace = $derived(activity && formatPace(activity, units));
	const route = $derived(activity?.route && routePath(activity.route));
</script>

<div class={['for-my', settings.label && 'pt-8']}>
	{#if activity}
		<div class={['activity', example && 'opacity-60']}>
			<p class="meta">
				<SportIcon sport={activity.sport} />
				<span class="truncate">{sportName(activity.sport)} · {formatDate(activity)}</span>
			</p>
			{#if activity.title}
				<p class="title">{activity.title}</p>
			{/if}
			{#if route}
				<svg
					class="route text-accent-600 dark:text-accent-400 accent:text-current"
					viewBox="-4 -4 108 108"
					aria-hidden="true"
				>
					<path d={route.d} />
					<circle cx={route.start[0]} cy={route.start[1]} r="2.6" class="start" />
					<circle cx={route.end[0]} cy={route.end[1]} r="2.6" />
				</svg>
			{:else}
				<span class="route mark" aria-hidden="true">
					<SportIcon sport={activity.sport} size={96} />
				</span>
			{/if}
			<p class="headline">
				{#if official && time}
					{formatDuration(time)}
				{:else if activity.distance}
					{formatDistance(activity.distance, units, activity.sport)}
				{:else if time}
					{formatDuration(time)}
				{/if}
			</p>
			<p class="stats">
				{#if official && activity.distance}
					<span>{formatDistance(activity.distance, units, activity.sport)}</span>
				{:else if activity.distance && time}
					<span>{formatDuration(time)}</span>
				{/if}
				{#if pace}<span>{pace}</span>{/if}
				{#if activity.elevationGain}
					<span>↑ {formatElevation(activity.elevationGain, units)}</span>
				{/if}
			</p>
		</div>
		{#if example}
			<p class="note">Sign in to show your latest activity</p>
		{:else}
			<ClientLink {activity} {editing} />
		{/if}
	{:else if record === null || (guest && !editing)}
		<p class="m-auto text-center text-sm opacity-75">No activity yet</p>
	{:else}
		<LiveStatus
			pending={live.pending}
			loading="Loading activity…"
			unavailable="Activity unavailable"
		/>
	{/if}
</div>

<style>
	.for-my {
		position: relative;
		display: flex;
		height: 100%;
		container: for-my / size;
	}
	.activity {
		display: grid;
		grid-template:
			'meta' auto
			'title' auto
			'route' minmax(0, 1fr)
			'headline' auto
			'stats' auto
			/ minmax(0, 1fr);
		row-gap: 0.15rem;
		width: 100%;
		min-width: 0;
		padding: var(--inset, 1rem);
	}
	.meta {
		grid-area: meta;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-width: 0;
		/* Room for the app's logo in the corner. */
		padding-right: 1.5rem;
		font-size: 0.8rem;
		opacity: 0.75;
	}
	.title {
		grid-area: title;
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.headline {
		grid-area: headline;
	}
	.stats {
		grid-area: stats;
	}
	.route {
		grid-area: route;
		display: none;
		width: 100%;
		height: 100%;
		min-height: 0;
		padding: 0.5rem 0;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.mark {
		place-content: center;
		justify-items: center;
		opacity: 0.15;
	}
	.route path {
		vector-effect: non-scaling-stroke;
	}
	.route circle {
		fill: currentColor;
		stroke: none;
	}
	.route circle.start {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
	}
	.headline {
		font-family: var(--theme-font-heading, inherit);
		font-size: clamp(1.5rem, 14cqw, 3rem);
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
	.note {
		position: absolute;
		inset: auto 0 0.5rem;
		text-align: center;
		font-size: 0.8rem;
	}
	/* The number first; the route only once there is room for it, beside the numbers when wide. */
	@container for-my (height >= 240px) {
		.route {
			display: block;
		}
		.mark {
			display: grid;
		}
	}
	@container for-my (aspect-ratio > 1.6) and (height >= 120px) {
		.activity {
			grid-template:
				'meta route' auto
				'title route' auto
				'. route' minmax(0, 1fr)
				'headline route' auto
				'stats route' auto
				/ minmax(0, 1fr) 42%;
			column-gap: 1rem;
		}
		.route {
			display: block;
			/* Below the app's logo. */
			padding: 1.5rem 0 0;
		}
		.mark {
			display: grid;
		}
	}
	@container for-my (height < 150px) {
		.title {
			display: none;
		}
	}
	@container for-my (height < 120px) {
		.stats {
			display: none;
		}
	}
	@container for-my (width < 140px) {
		.meta span {
			display: none;
		}
	}
</style>
