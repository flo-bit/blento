<script lang="ts">
	import { TangledActivity, type TangledActivityResult } from '@atmo-dev/kit/tangled';

	let { activity }: { activity: TangledActivityResult } = $props();
	// Bobbin returns UTC months, not days. Do not invent missing buckets or a daily heatmap.
	const months = $derived([...activity.months].reverse());
	const total = $derived(months.reduce((sum, month) => sum + month.commits, 0));
	const max = $derived(Math.max(1, ...months.map((month) => month.commits)));
	const label = new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit', timeZone: 'UTC' });
	function date(start: string) {
		const time = Date.parse(start);
		return Number.isFinite(time) ? label.format(time) : start.slice(0, 7);
	}
</script>

{#if months.length}
	<div class="chart">
		<p class="truncate font-semibold tabular-nums">
			{total}
			{total === 1 ? 'commit' : 'commits'}
		</p>
		<ol class="bars" aria-label="Commits by month">
			{#each months as month (month.start)}
				<li title="{date(month.start)}: {month.commits}">
					<span class="sr-only">{date(month.start)}: {month.commits}</span>
					<span
						class="bar bg-accent-600 dark:bg-accent-400 accent:bg-current"
						style:height="{(100 * month.commits) / max}%"
					></span>
				</li>
			{/each}
		</ol>
		<div class="flex justify-between text-xs opacity-75">
			<span>{date(months[0].start)}</span>
			{#if months.length > 1}<span>{date(months[months.length - 1].start)}</span>{/if}
		</div>
	</div>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scroll region) -->
	<section class="timeline" aria-label="Monthly activity" tabindex="0">
		{#if activity.truncated}<p class="mb-2 text-xs">Partial activity</p>{/if}
		<TangledActivity months={activity.months} />
	</section>
{:else}
	<p class="m-auto text-sm">No public activity</p>
{/if}

<style>
	.chart {
		display: grid;
		grid-template-rows: auto 1fr auto;
		gap: 0.3rem;
		flex: 1;
		margin: 0 var(--inset) var(--inset);
	}
	.bars {
		display: flex;
		gap: clamp(2px, 1cqw, 8px);
	}
	.bars li {
		display: flex;
		align-items: end;
		flex: 1;
		background: color-mix(in srgb, currentColor 6%, transparent);
		border-radius: 4px;
	}
	.bar {
		width: 100%;
		border-radius: inherit;
	}
	.timeline {
		display: none;
	}
	@container tangled (height >= 320px) {
		.chart {
			flex: 0 0 36%;
		}
		.timeline {
			display: block;
			min-height: 0;
			overflow: auto;
			margin: 0 var(--inset) var(--inset);
		}
	}
</style>
