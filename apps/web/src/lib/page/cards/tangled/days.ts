import type { TangledActivityResult } from '@atmo-dev/kit/tangled-data';

const DAY = 86_400_000;
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Kit returns the actor's public ticket openings with timestamps. The monthly commit
 * totals and repo activities have no timestamps and must never be treated as days. */
export function ticketWeeks(activity: TangledActivityResult, asOf: string) {
	const end = Date.parse(asOf);
	if (!Number.isFinite(end)) return null;
	const today = Date.parse(isoDay(end));
	const covered = new Set<string>();
	const incomplete = new Set<string>();
	const counts = new Map<string, number>();
	const seen = new Set<string>();
	for (const month of activity.months) {
		const time = Date.parse(month.start);
		if (!Number.isFinite(time) || time > end) continue;
		const key = isoDay(time).slice(0, 7);
		covered.add(key);
		for (const item of [...month.issues, ...month.pulls]) {
			const created = Date.parse(item.createdAt);
			if (
				!Number.isFinite(created) ||
				!/(Z|[+-]\d\d:\d\d)$/i.test(item.createdAt) ||
				created > end ||
				!isoDay(created).startsWith(key)
			) {
				incomplete.add(key);
				continue;
			}
			if (seen.has(item.uri)) continue;
			seen.add(item.uri);
			const day = isoDay(created);
			counts.set(day, (counts.get(day) ?? 0) + 1);
		}
	}
	if (!covered.size) return null;
	const first = Date.parse([...covered].sort()[0] + '-01');
	const sunday = today - new Date(today).getUTCDay() * DAY;
	// Never allocate an unbounded interval from an upstream timestamp.
	const start = Math.max(sunday - 52 * 7 * DAY, first - new Date(first).getUTCDay() * DAY);
	const weeks = [];
	let partial = activity.truncated || incomplete.size > 0;
	for (let week = start; week <= today; week += 7 * DAY) {
		const days = [];
		for (let i = 0; i < 7; i++) {
			const date = week + i * DAY;
			if (date < first || date > today) continue;
			const day = isoDay(date);
			const key = day.slice(0, 7);
			const unknown = activity.truncated || !covered.has(key) || incomplete.has(key);
			partial ||= unknown;
			// No reported tickets is zero only within an untruncated, returned month.
			const count = counts.get(day) ?? (unknown ? null : 0);
			days.push({ day, row: i + 1, count, partial: unknown, level: Math.min(4, count ?? 0) });
		}
		weeks.push(days);
	}
	return { weeks, partial };
}
