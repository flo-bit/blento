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

	let now = $state(Date.now());

	// Minutes are the finest step anyone reads on a card; re-render at that pace.
	$effect(() => {
		const timer = setInterval(() => (now = Date.now()), 30_000);
		return () => clearInterval(timer);
	});
</script>

<span class={className} title={new Date(date).toLocaleString()}>
	{relativeTime(date, locale, now)}
</span>
