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

	let clockParts = $derived.by(() => {
		try {
			return new Intl.DateTimeFormat('en-US', {
				timeZone: cardData.timezone || 'UTC',
				hour: '2-digit',
				minute: '2-digit',
				second: '2-digit',
				hour12: false
			}).formatToParts(now);
		} catch {
			return null;
		}
	});

	let clockHours = $derived(
		clockParts ? parseInt(clockParts.find((p) => p.type === 'hour')?.value || '0') : 0
	);

	let clockMinutes = $derived(
		clockParts ? parseInt(clockParts.find((p) => p.type === 'minute')?.value || '0') : 0
	);

	let clockSeconds = $derived(
		clockParts ? parseInt(clockParts.find((p) => p.type === 'second')?.value || '0') : 0
	);

	let timezoneDisplay = $derived.by(() => {
		if (!cardData.timezone) return '';
		try {
			const formatter = new Intl.DateTimeFormat('en-US', {
				timeZone: cardData.timezone,
				timeZoneName: 'short'
			});
			const parts = formatter.formatToParts(now);
			return parts.find((p) => p.type === 'timeZoneName')?.value || cardData.timezone;
		} catch {
			return cardData.timezone;
		}
	});
</script>

{#if browser}
	<div class="@container flex h-full w-full flex-col items-center justify-center p-4">
		{#if !clockParts}<span>Unknown time zone</span>
		{:else if data?.settings?.look === 'analog'}
			<svg
				class="min-h-0 w-full flex-1"
				viewBox="0 0 100 100"
				role="img"
				aria-label={`${clockHours}:${String(clockMinutes).padStart(2, '0')}`}
				stroke="currentColor"
				stroke-linecap="round"
			>
				{#each Array(12) as _, i (i)}<path
						d="M50 4v5"
						stroke-width={i % 3 ? 1 : 3}
						transform={`rotate(${i * 30} 50 50)`}
					/>{/each}
				<path
					d="M50 50V25"
					stroke-width="6"
					transform={`rotate(${clockHours * 30 + clockMinutes / 2} 50 50)`}
				/>
				<path d="M50 50V14" stroke-width="4" transform={`rotate(${clockMinutes * 6} 50 50)`} />
				<path
					class="stroke-accent-500 motion-reduce:hidden"
					d="M50 56V12"
					transform={`rotate(${clockSeconds * 6} 50 50)`}
				/>
			</svg>
		{:else if data?.settings?.look === 'stacked'}
			<div
				class="flex min-h-0 w-full flex-1 flex-col items-center justify-center font-bold tabular-nums"
				style="container-type:size"
			>
				<span class="text-[min(60cqw,50cqh)] leading-none">
					{String(clockHours).padStart(2, '0')}
				</span><span class="text-[min(60cqw,50cqh)] leading-none opacity-65">
					{String(clockMinutes).padStart(2, '0')}
				</span>
			</div>
		{:else}
			<NumberFlowGroup>
				<div
					class="text-base-900 dark:text-base-100 accent:text-base-900 flex items-center text-[min(18cqw,1.875rem)] font-bold @xs:text-4xl @sm:text-5xl @md:text-6xl @lg:text-7xl"
					style="font-variant-numeric: tabular-nums;"
				>
					<NumberFlow value={clockHours} format={{ minimumIntegerDigits: 2 }} />

					<span class="text-base-400 dark:text-base-500 accent:text-accent-950 mx-0.5">:</span>

					<NumberFlow
						value={clockMinutes}
						format={{ minimumIntegerDigits: 2 }}
						digits={{ 1: { max: 5 } }}
						trend={1}
					/>
					<span class="text-base-400 dark:text-base-500 accent:text-accent-950 mx-0.5">:</span>
					<NumberFlow
						value={clockSeconds}
						format={{ minimumIntegerDigits: 2 }}
						digits={{ 1: { max: 5 } }}
						trend={1}
					/>
				</div>
			</NumberFlowGroup>
		{/if}
		{#if timezoneDisplay}
			<div class="text-base-500 dark:text-base-400 accent:text-base-600 mt-1 text-xs @sm:text-sm">
				{timezoneDisplay}
			</div>
		{/if}
	</div>
{/if}
