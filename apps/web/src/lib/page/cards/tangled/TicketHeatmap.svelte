<script lang="ts">
	import type { TangledActivityResult } from '@atmo-dev/kit/tangled-data';
	import { ticketWeeks } from './days.ts';

	let { activity, asOf }: { activity: TangledActivityResult; asOf?: string } = $props();
	const calendar = $derived(asOf ? ticketWeeks(activity, asOf) : null);
	const weeks = $derived(calendar?.weeks.toReversed() ?? []);
	const latest = $derived(weeks[0]?.at(-1)?.day);
	let selected = $state<string>();
	let detail = $state<string>();
	let grid = $state<HTMLDivElement>();
	function move(event: KeyboardEvent, day: string) {
		const offset = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!offset || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		const next = new Date(Date.parse(day) + offset * 86_400_000).toISOString().slice(0, 10);
		grid?.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus();
	}
</script>

{#if calendar}
	<div class="tickets">
		<div class="space">
			<div
				class="weeks dark:[--l1:var(--accent-900)] dark:[--l2:var(--accent-700)] dark:[--l3:var(--accent-500)] dark:[--l4:var(--accent-300)]"
				bind:this={grid}
				role="group"
				aria-label="Public issues and pull requests opened by UTC day, as reported by Tangled. Use arrow keys to explore."
			>
				{#each weeks as week (week[0].day)}
					<div class="week">
						{#each { length: week[0].row - 1 } as _, i (i)}<span></span>{/each}
						{#each week as day (day.day)}
							{@const value =
								day.count === null ? 'unknown' : `${day.count}${day.partial ? '+' : ''}`}
							{@const label = `${day.day}: ${value}`}
							<button
								type="button"
								data-day={day.day}
								aria-label={label}
								title={label}
								class:missing={day.count === null}
								data-level={day.level}
								tabindex={(selected ?? latest) === day.day ? 0 : -1}
								onkeydown={(event) => move(event, day.day)}
								onfocus={() => {
									selected = day.day;
									detail = label;
								}}
								onclick={(event) => event.currentTarget.focus()}
								onblur={() => (detail = undefined)}
							>
							</button>
						{/each}
					</div>
				{/each}
			</div>
		</div>
		<p class="truncate text-xs tabular-nums opacity-80" aria-live="polite">
			{detail ?? (calendar.partial ? 'Partial data · UTC' : `UTC · ${latest}`)}
		</p>
	</div>
{:else}
	<p class="m-auto text-sm">Activity unavailable</p>
{/if}

<style>
	.tickets {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		gap: 4px;
		flex: 1;
		min-height: 0;
		margin: 0 var(--inset) var(--inset);
		--l1: var(--accent-200);
		--l2: var(--accent-400);
		--l3: var(--accent-600);
		--l4: var(--accent-800);
	}
	.space {
		container-type: size;
		display: grid;
		place-items: center;
	}
	/* CSS computes whole columns before hydration. Right-to-left scrolling starts at the latest
	   week and still lets a phone scroll back without moving or resizing the labels. */
	.weeks {
		--pitch: clamp(6px, round(down, calc(100cqh / 7), 1px), 20px);
		--l0: color-mix(in srgb, currentColor 8%, transparent);
		display: flex;
		direction: rtl;
		overflow-x: auto;
		scrollbar-width: none;
		scroll-snap-type: x mandatory;
		max-width: round(down, 100cqw, var(--pitch));
	}
	:global(.accent) .weeks {
		--l1: color-mix(in srgb, currentColor 30%, transparent);
		--l2: color-mix(in srgb, currentColor 50%, transparent);
		--l3: color-mix(in srgb, currentColor 75%, transparent);
		--l4: currentColor;
	}
	.week {
		display: grid;
		grid-template-rows: repeat(7, var(--pitch));
		flex: 0 0 var(--pitch);
		scroll-snap-align: start;
	}
	button {
		display: grid;
		padding: 1px;
		border: 0;
		background: none;
		cursor: pointer;
	}
	button::before {
		content: '';
		background: var(--fill, var(--l0));
		border-radius: calc(var(--pitch) * 0.16);
	}
	button[data-level='1'] {
		--fill: var(--l1);
	}
	button[data-level='2'] {
		--fill: var(--l2);
	}
	button[data-level='3'] {
		--fill: var(--l3);
	}
	button[data-level='4'] {
		--fill: var(--l4);
	}
	button.missing::before {
		background: repeating-linear-gradient(135deg, transparent 0 2px, currentColor 2px 3px);
		opacity: 0.28;
	}
	button:focus,
	button:hover {
		outline: 1px solid currentColor;
		outline-offset: -1px;
	}
	@container tangled (width >= 320px) {
		.tickets {
			--inset: 20px;
			margin-bottom: 14px;
		}
	}
</style>
