import type { FeedEvents, ListEntry } from './types.ts';
import { isUpcoming } from './upcoming.ts';

/** The server has already ordered the merge. Only availability changes with the clock. */
export function upcomingFeed(entries: ListEntry[], events: FeedEvents, now: number) {
	const visible = [...entries];
	const seen = new Set(
		entries.map((entry) => (entry.kind === 'link' ? entry.href : entry.post.uri))
	);
	let inserted = 0;
	for (const { index, entry, endsAt } of events.candidates) {
		if (inserted >= events.limit || index + inserted >= events.total) break;
		if (seen.has(entry.href) || !isUpcoming({ startsAt: entry.date, endsAt }, now)) continue;
		seen.add(entry.href);
		visible.splice(index + inserted++, 0, entry);
	}
	return visible.slice(0, events.total);
}
