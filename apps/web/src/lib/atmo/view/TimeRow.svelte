<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	let {
		clock,
		timezone,
		targetDate,
		label,
		caption
	}: {
		clock: boolean;
		timezone?: string;
		targetDate?: string;
		label?: string;
		caption?: Snippet<[string]>;
	} = $props();
	let now = $state<number>();
	onMount(() => {
		const update = () => (now = Date.now());
		update();
		const timer = setInterval(update, 1000);
		return () => clearInterval(timer);
	});
	let zone = $derived(timezone || 'UTC');
	let formatter = $derived.by(() => {
		try {
			return new Intl.DateTimeFormat('en-GB', {
				timeZone: zone,
				hour: '2-digit',
				minute: '2-digit',
				second: '2-digit'
			});
		} catch {
			return null;
		}
	});
	let target = $derived(Date.parse(targetDate ?? ''));
	let valid = $derived(Number.isFinite(target));
	let past = $derived(valid && now !== undefined && target < now);
	let title = $derived(
		label || (clock ? zone.split('/').at(-1)?.replaceAll('_', ' ') : past ? 'Elapsed' : 'Countdown')
	);
	let date = $derived(
		valid && now !== undefined
			? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(target)
			: ''
	);
	let time = $derived.by(() => {
		if (now === undefined) return '';
		if (clock) return formatter?.format(now) ?? 'Unknown time zone';
		if (!valid) return 'Choose a date';
		const seconds = Math.floor(Math.abs(target - now) / 1000);
		const days = Math.floor(seconds / 86400);
		const digits = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
			.map((n) => String(n).padStart(2, '0'))
			.join(':');
		return (days ? `${days}d ` : '') + digits;
	});
</script>

<div class="flex min-h-20 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-4">
	<div class="min-w-0 break-words">
		<div class="font-semibold">
			{#if label && caption}{@render caption(label)}{:else}{title}{/if}
		</div>
		{#if date}<div class="text-xs opacity-70">{date}</div>{/if}
	</div>
	<span
		class={[
			'font-semibold tabular-nums',
			clock || valid ? 'text-2xl tracking-tight' : 'text-sm opacity-65'
		]}
	>
		{time}
	</span>
</div>
