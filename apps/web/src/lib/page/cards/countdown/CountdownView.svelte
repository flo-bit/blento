<script lang="ts">
	import NumberFlow, { NumberFlowGroup } from '@number-flow/svelte';
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { onMount } from 'svelte';
	import type { CardData } from '../../context.ts';

	let { data, editing }: CardViewProps<CardData> = $props();

	let cardData = $derived((data?.settings ?? {}) as { timezone?: string; targetDate?: string });

	// The time is the browser's: the server renders no clock (the stored page has none).
	const browser = typeof document !== 'undefined';
	// eslint-disable-next-line no-restricted-syntax -- read only in the browser (`{#if browser}`)
	let now = $state(browser ? new Date() : new Date(0));

	onMount(() => {
		if (editing) return;
		const interval = setInterval(() => {
			// eslint-disable-next-line no-restricted-syntax -- after mount, in the browser
			now = new Date();
		}, 1000);
		return () => clearInterval(interval);
	});

	// Countdown to target date
	let eventDiff = $derived.by(() => {
		if (!cardData.targetDate) return null;
		const remaining = new Date(cardData.targetDate).getTime() - now.getTime();
		if (!Number.isFinite(remaining)) return null;
		// The smallest displayed unit is a second. Never show zero before the target.
		return remaining > 0 ? Math.max(1000, remaining) : 0;
	});

	let eventDays = $derived(eventDiff !== null ? Math.floor(eventDiff / (1000 * 60 * 60 * 24)) : 0);

	let eventHours = $derived(
		eventDiff !== null ? Math.floor((eventDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)) : 0
	);

	let eventMinutes = $derived(
		eventDiff !== null ? Math.floor((eventDiff % (1000 * 60 * 60)) / (1000 * 60)) : 0
	);

	let eventSeconds = $derived(
		eventDiff !== null ? Math.floor((eventDiff % (1000 * 60)) / 1000) : 0
	);

	// Check if event is in the past (elapsed mode)
	let isEventPast = $derived.by(() => {
		if (!cardData.targetDate) return false;
		return now.getTime() > new Date(cardData.targetDate).getTime();
	});

	// Elapsed time since past event
	let elapsedDiff = $derived.by(() => {
		if (!isEventPast || !cardData.targetDate) return null;
		return now.getTime() - new Date(cardData.targetDate).getTime();
	});

	let elapsedYears = $derived(
		elapsedDiff !== null ? Math.floor(elapsedDiff / (1000 * 60 * 60 * 24 * 365)) : 0
	);

	let elapsedDays = $derived(
		elapsedDiff !== null
			? Math.floor((elapsedDiff % (1000 * 60 * 60 * 24 * 365)) / (1000 * 60 * 60 * 24))
			: 0
	);

	let elapsedHours = $derived(
		elapsedDiff !== null ? Math.floor((elapsedDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)) : 0
	);

	let elapsedMinutes = $derived(
		elapsedDiff !== null ? Math.floor((elapsedDiff % (1000 * 60 * 60)) / (1000 * 60)) : 0
	);

	let elapsedSeconds = $derived(
		elapsedDiff !== null ? Math.floor((elapsedDiff % (1000 * 60)) / 1000) : 0
	);
</script>

{#if browser}
	<div
		class="countdown @container flex h-full w-full flex-col items-center justify-center p-4"
		class:short={(elapsedDiff ?? eventDiff ?? Infinity) < 3600000}
	>
		{#if eventDiff !== null && ['calendar', 'type'].includes(data?.settings?.look ?? '')}
			{@const diff = elapsedDiff ?? eventDiff}
			{@const unit =
				diff >= 86400000 ? 'day' : diff >= 3600000 ? 'hour' : diff >= 60000 ? 'minute' : 'second'}
			{@const value = Math.floor(
				diff / { day: 86400000, hour: 3600000, minute: 60000, second: 1000 }[unit]
			)}
			<div
				class="flex size-full flex-col items-center justify-center gap-1 text-center"
				style="container-type:size"
			>
				{#if data?.settings?.look === 'calendar' && cardData.targetDate}<span
						class="bg-accent-500 rounded-md px-2 py-1 text-xs font-semibold text-white"
					>
						{new Date(cardData.targetDate).toLocaleDateString('en-US', {
							month: 'short',
							day: 'numeric',
							year: 'numeric'
						})}
					</span>{/if}
				<strong class="text-[min(30cqw,42cqh)] leading-none tabular-nums">{value}</strong><span
					class="text-sm"
				>
					{unit}{value === 1 ? '' : 's'}
					{isEventPast ? 'ago' : 'left'}
				</span>
			</div>
		{:else if isEventPast && elapsedDiff !== null}
			<!-- Elapsed time since past event -->
			<NumberFlowGroup>
				<div
					class="text-base-900 dark:text-base-100 accent:text-base-900 flex items-baseline gap-4 text-center @sm:gap-6 @md:gap-8"
					style="font-variant-numeric: tabular-nums;"
				>
					{#if elapsedYears > 0}
						<div class="flex flex-col items-center">
							<NumberFlow
								value={elapsedYears}
								trend={1}
								class="text-3xl font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
							/>
							<span class="text-base-500 dark:text-base-400 accent:text-accent-950 text-xs">
								{elapsedYears === 1 ? 'year' : 'years'}
							</span>
						</div>
					{/if}
					{#if elapsedYears > 0 || elapsedDays > 0}
						<div class="flex flex-col items-center">
							<NumberFlow
								value={elapsedDays}
								trend={1}
								class="text-3xl font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
							/>
							<span class="text-base-500 dark:text-base-400 accent:text-accent-950 text-xs">
								{elapsedDays === 1 ? 'day' : 'days'}
							</span>
						</div>
					{/if}
					<div class="flex flex-col items-center">
						<NumberFlow
							value={elapsedHours}
							trend={1}
							format={{ minimumIntegerDigits: 2 }}
							class="text-3xl font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
						/>
						<span class="text-base-500 dark:text-base-400 accent:text-accent-950 text-xs">hrs</span>
					</div>
					<div class="flex flex-col items-center">
						<NumberFlow
							value={elapsedMinutes}
							trend={1}
							format={{ minimumIntegerDigits: 2 }}
							digits={{ 1: { max: 5 } }}
							class="text-3xl font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
						/>
						<span class="text-base-500 dark:text-base-400 accent:text-accent-950 text-xs">min</span>
					</div>
					<div class="flex flex-col items-center">
						<NumberFlow
							value={elapsedSeconds}
							trend={1}
							format={{ minimumIntegerDigits: 2 }}
							digits={{ 1: { max: 5 } }}
							class="text-3xl font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
						/>
						<span class="text-base-500 dark:text-base-400 accent:text-accent-950 text-xs">sec</span>
					</div>
				</div>
			</NumberFlowGroup>
		{:else if eventDiff !== null}
			<!-- Countdown to future event -->
			<NumberFlowGroup>
				<div
					class="text-base-900 dark:text-base-100 accent:text-base-900 flex items-baseline gap-4 text-center @sm:gap-6 @md:gap-8"
					style="font-variant-numeric: tabular-nums;"
				>
					{#if eventDays > 0}
						<div class="flex flex-col items-center">
							<NumberFlow
								value={eventDays}
								trend={-1}
								class="text-3xl font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
							/>
							<span class="text-base-500 dark:text-base-400 accent:text-accent-950 text-xs">
								{eventDays === 1 ? 'day' : 'days'}
							</span>
						</div>
					{/if}
					<div class="flex flex-col items-center">
						<NumberFlow
							value={eventHours}
							trend={-1}
							format={{ minimumIntegerDigits: 2 }}
							class="text-3xl font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
						/>
						<span class="text-base-500 dark:text-base-400 accent:text-accent-950 text-xs">hrs</span>
					</div>
					<div class="flex flex-col items-center">
						<NumberFlow
							value={eventMinutes}
							trend={-1}
							format={{ minimumIntegerDigits: 2 }}
							digits={{ 1: { max: 5 } }}
							class="text-3xl font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
						/>
						<span class="text-base-500 dark:text-base-400 accent:text-accent-950 text-xs">min</span>
					</div>
					<div class="flex flex-col items-center">
						<NumberFlow
							value={eventSeconds}
							trend={-1}
							format={{ minimumIntegerDigits: 2 }}
							digits={{ 1: { max: 5 } }}
							class="text-3xl font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
						/>
						<span class="text-base-500 dark:text-base-400 accent:text-accent-950 text-xs">sec</span>
					</div>
				</div>
			</NumberFlowGroup>
		{:else}
			<div class="text-sm opacity-75">{cardData.targetDate ? 'Invalid date' : 'Choose a date'}</div>
		{/if}
	</div>
{/if}

<style>
	/* At narrow sizes keep the most significant units instead of clipping the ends. */
	@container (width < 24rem) {
		.countdown .items-baseline {
			gap: 3cqw;
		}
		.countdown .items-baseline :global(.text-3xl) {
			font-size: min(11cqw, 2rem);
		}
	}
	@container (width < 16rem) {
		.countdown .items-baseline > div:nth-child(n + 4) {
			display: none;
		}
	}
	@container (width < 10rem) {
		/* Under an hour the two useful units are minutes and seconds. */
		.countdown.short .items-baseline > div:first-child,
		.countdown:not(.short) .items-baseline > div:nth-child(n + 3) {
			display: none;
		}
		.countdown .items-baseline :global(.text-3xl) {
			font-size: 15cqw;
		}
	}
</style>
