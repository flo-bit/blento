<script lang="ts" module>
	// One minute, hour, day, week, month and year in seconds, and the unit each one ends.
	const cutoffs = [60, 3600, 86400, 86400 * 7, 86400 * 30, 86400 * 365, Infinity];
	const units = ['seconds', 'minutes', 'hours', 'days', 'weeks', 'months', 'years'] as const;

	// One formatter per locale, kept for the life of the page (a plain cache, not UI state).
	const formatters: Record<string, Intl.RelativeTimeFormat> = {};
	const formatter = (locale: string) =>
		(formatters[locale] ??= new Intl.RelativeTimeFormat(locale, {
			numeric: 'always',
			style: 'narrow'
		}));

	/** "8mo", "3d", "in 2h": the narrow relative time, without "ago". */
	// eslint-disable-next-line no-restricted-properties -- callers in render code pass `now`
	export function relativeTime(date: Date | number, locale: string, now = Date.now()) {
		const time = typeof date === 'number' ? date : date.getTime();
		const seconds = Math.round((time - now) / 1000);
		const index = cutoffs.findIndex((cutoff) => cutoff > Math.abs(seconds));
		const divisor = index ? cutoffs[index - 1] : 1;
		return formatter(locale)
			.format(Math.round(seconds / divisor), units[index])
			.replace('ago', '');
	}
</script>

<script lang="ts">
	let {
		date,
		locale,
		class: className
	}: { date: Date | number; locale: string; class?: string } = $props();

	// "3d" depends on when it is read: the browser fills it in, so the page's HTML is the same
	// whenever it is rendered (planning/page-cache.md §7.3). Minutes are the finest step anyone
	// reads on a card; re-render at that pace.
	let now = $state<number | undefined>(undefined);
	$effect(() => {
		/* eslint-disable no-restricted-properties -- an effect: the browser only */
		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 30_000);
		/* eslint-enable no-restricted-properties */
		return () => clearInterval(timer);
	});

	const time = $derived(typeof date === 'number' ? date : date.getTime());
</script>

<time
	class={className}
	datetime={Number.isNaN(time) ? undefined : new Date(time).toISOString()}
	title={now === undefined || Number.isNaN(time) ? undefined : new Date(time).toLocaleString()}
>
	{now === undefined || Number.isNaN(time) ? '' : relativeTime(time, locale, now)}
</time>
