<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { siGithub } from 'simple-icons';
	import AppExample from '../apps/AppExample.svelte';
	import Button from '../../components/Button.svelte';
	import { getPageHost, noAction, type CardData } from '../../context.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import { safeHref, cellStyle } from '../../safe.ts';
	import type { GitHubContributionsData } from './types.ts';

	// `data.loaded`: the profile `load` read; `live` in the browser when the render had none.
	//
	// Nothing moves when the data arrives. The header and the count line have their size from the
	// card's shape alone (container queries), the graph keeps its area whether it is loading,
	// empty or drawn, and the squares size themselves in CSS: the newest whole weeks that fit,
	// in one band or two. No measuring.
	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const qrOverlay = host.qr ?? noAction;
	const settings = $derived(data?.settings ?? {});
	const look = $derived(String(settings.look ?? 'auto'));

	const githubUrl = $derived(`https://github.com/${settings.user}`);
	const live = useLive(
		host,
		(sources) => loads.githubProfile(nodeFor('githubProfile', settings, host.did), sources),
		() => !!data?.loaded || !settings.user
	);
	const profile = $derived((data?.loaded ?? live.value) as GitHubContributionsData | undefined);
	const calendar = $derived(profile?.contributionsCollection?.contributionCalendar);
	// GitHub's shading as a level, 0 to 4 (the loader sends the colour of each).
	const LEVELS = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];
	// Newest first: the graph fills from the right and older weeks wrap out of sight.
	const weeks = $derived(
		(calendar?.weeks ?? [])
			.filter((week) => week.contributionDays?.length)
			.map((week) => ({
				key: week.contributionDays[0].date,
				days: week.contributionDays.map((day) => ({
					date: day.date,
					count: day.contributionCount,
					level: Math.max(0, LEVELS.indexOf(day.color)),
					row: new Date(`${day.date}T00:00:00Z`).getUTCDay() + 1
				}))
			}))
			.reverse()
	);
	const total = $derived(calendar?.totalContributions);
	const number = new Intl.NumberFormat('en-US');
</script>

{#if !settings.user && !profile}
	{#if isEditing}
		<AppExample hint="Enter a GitHub username">
			<div class="absolute inset-0 flex flex-col items-center justify-center gap-2">
				<svg viewBox="0 0 24 24" class="size-6 fill-current"><path d={siGithub.path} /></svg>
				{#if look === 'stats'}<strong class="text-xl">324 contributions</strong>{:else}
					<svg viewBox="0 0 99 34" class="min-h-0 w-full max-w-64 fill-current">
						{#each Array(140) as _, i (i)}
							<rect
								x={Math.floor(i / 7) * 5}
								y={(i % 7) * 5}
								width="4"
								height="4"
								rx="0.8"
								opacity={0.15 + ((i * 3 + Math.floor(i / 5)) % 7) / 9}
							/>
						{/each}
					</svg>
				{/if}
			</div>
		</AppExample>
	{:else}<div class="grid h-full place-items-center text-sm">Profile unavailable</div>{/if}
{:else}
	<div class={['profile', look === 'stats' && 'stats', look === 'github' && 'original']}>
		<div class="head">
			<svg viewBox="0 0 24 24" class="mark fill-current" role="img" aria-label="GitHub">
				<path d={siGithub.path} />
			</svg>
			<strong class="name" title={String(settings.user ?? '')}>{settings.user}</strong>
			<span class="follow z-50">
				<Button href={safeHref(githubUrl)} target="_blank" rel="noopener noreferrer">Follow</Button>
			</span>
		</div>
		<!-- Always one line high, with or without the number. -->
		<p class="count">
			{#if total !== undefined}
				<b>{number.format(total)}</b>
				{total === 1 ? 'contribution' : 'contributions'}<span class="period">
					in the last year
				</span>
			{:else}
				{live.pending && !profile ? 'Loading activity…' : 'Activity unavailable'}
			{/if}
		</p>
		<div
			class="heat"
			role="img"
			aria-label={total === undefined
				? 'Contribution graph'
				: `${number.format(total)} contributions in the last year`}
		>
			<div class="weeks">
				{#each weeks as week (week.key)}
					<div class="week">
						{#each week.days as day (day.date)}
							<i
								class="l{day.level}"
								style={cellStyle({ 'grid-row': day.row })}
								title="{day.date}: {day.count} contribution{day.count === 1 ? '' : 's'}"
							></i>
						{/each}
					</div>
				{/each}
			</div>
		</div>
	</div>

	{#if (settings.href || settings.user) && !isEditing}
		<a
			href={safeHref(settings.href || githubUrl)}
			class="absolute inset-0 h-full w-full focus-visible:outline-2 focus-visible:-outline-offset-2"
			target="_blank"
			rel="noopener noreferrer"
			use:qrOverlay={{
				context: {
					title: settings.user,
					icon: siGithub.svg,
					iconColor: siGithub.hex
				}
			}}
		>
			<span class="sr-only">View {settings.user ?? 'profile'} on GitHub</span>
		</a>
	{/if}
{/if}

<style>
	.profile {
		--l0: color-mix(in srgb, currentColor 8%, transparent);
		--l1: color-mix(in srgb, var(--accent-500) 30%, transparent);
		--l2: color-mix(in srgb, var(--accent-500) 55%, transparent);
		--l3: color-mix(in srgb, var(--accent-500) 80%, transparent);
		--l4: var(--accent-500);
		container: github / size;
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 1rem;
		overflow: hidden;
	}
	:global(.accent) .profile {
		--l1: color-mix(in srgb, var(--accent-800) 30%, transparent);
		--l2: color-mix(in srgb, var(--accent-800) 55%, transparent);
		--l3: color-mix(in srgb, var(--accent-800) 80%, transparent);
		--l4: var(--accent-800);
	}
	.original {
		--l1: #9be9a8;
		--l2: #40c463;
		--l3: #30a14e;
		--l4: #216e39;
	}
	.head {
		display: flex;
		flex: none;
		gap: 0.625rem;
		align-items: center;
		height: 2rem;
		min-width: 0;
	}
	.mark {
		flex: none;
		width: 1.375rem;
		height: 1.375rem;
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-size: 1.375rem;
		line-height: 2rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.follow {
		display: none;
		flex: none;
	}
	.count {
		flex: none;
		height: 1.25rem;
		overflow: hidden;
		font-size: 0.75rem;
		line-height: 1.25rem;
		text-overflow: ellipsis;
		white-space: nowrap;
		opacity: 0.75;
	}
	.count b {
		font-weight: 600;
	}
	/* The graph's area: whatever is left, held open while there is nothing to draw. */
	.heat {
		--gap: 2px;
		--bands: 1;
		--cell: clamp(4px, (100cqh - 6 * var(--gap)) / 7, 14px);
		container-type: size;
		display: flex;
		flex: 1;
		align-items: end;
		min-height: 0;
		margin-top: 0.5rem;
	}
	.weeks {
		display: flex;
		flex-flow: row-reverse wrap;
		gap: 0.625rem var(--gap);
		align-content: start;
		width: 100%;
		/* Exactly the bands that fit: a week that does not fit wraps below and is cut off whole. */
		height: calc(var(--bands) * (7 * var(--cell) + 6 * var(--gap)) + (var(--bands) - 1) * 0.625rem);
		overflow: hidden;
	}
	.week {
		display: grid;
		flex: none;
		grid-template-rows: repeat(7, var(--cell));
		gap: var(--gap);
		width: var(--cell);
	}
	i {
		border-radius: calc(var(--cell) * 0.2);
		background: var(--l0);
	}
	.l1 {
		background: var(--l1);
	}
	.l2 {
		background: var(--l2);
	}
	.l3 {
		background: var(--l3);
	}
	.l4 {
		background: var(--l4);
	}
	@container (height >= 13.5rem) {
		.weeks {
			--bands: 2;
			--cell: clamp(4px, (100cqh - 12 * var(--gap) - 0.625rem) / 14, 14px);
		}
	}
	@container github (width >= 18rem) {
		.follow {
			display: inline-flex;
		}
	}
	@container github (width < 13rem) {
		.period {
			display: none;
		}
		.name {
			font-size: 1.0625rem;
		}
	}
	/* Too short for a graph: the name and the number. */
	@container github (height < 7rem) {
		.heat {
			display: none;
		}
		.head {
			margin-top: auto;
		}
		.count {
			margin-bottom: auto;
		}
	}
	/* Numbers: no graph at any size, the count set large. */
	.stats {
		justify-content: center;
	}
	.stats .heat {
		display: none;
	}
	.stats .count {
		height: auto;
		margin-top: 0.5rem;
		white-space: normal;
		opacity: 1;
	}
	.stats .count b {
		display: block;
		font-size: clamp(1.5rem, 14cqmin, 3.5rem);
		line-height: 1.1;
		letter-spacing: -0.04em;
	}
</style>
