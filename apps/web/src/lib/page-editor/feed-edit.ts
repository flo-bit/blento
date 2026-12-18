import { fitPresentation, validateFeed, type Feed, type FeedSource } from '../page/feed.ts';

// Each inline edit is a whole, valid feed or an error. Nothing partial reaches the page.

const sum = (sources: FeedSource[]) =>
	Math.min(
		50,
		sources.reduce((n, s) => n + s.count, 0)
	);
/** Whether the total follows the sources (no cap of its own). */
const automatic = (feed: Feed) => feed.sources.length === 1 || feed.count >= sum(feed.sources);

function finish(feed: Feed, sources: FeedSource[], count?: number): Feed {
	const total = count ?? (automatic(feed) ? sum(sources) : Math.min(feed.count, sum(sources)));
	const next = validateFeed({ ...feed, sources, count: Math.max(1, total) });
	const presentation = fitPresentation({ ...next, presentation: feed.presentation });
	if (next.sources.some((s) => (s.pins?.length ?? 0) > Math.min(s.count, next.count)))
		throw new Error('Show at least as many as the pinned events.');
	return presentation ? { ...next, presentation } : next;
}

export function withSource(feed: Feed, index: number, patch: Partial<FeedSource>): Feed {
	const source = feed.sources[index];
	if (!source) throw new Error('This source is no longer here.');
	const next = { ...source, ...patch };
	for (const key of Object.keys(patch) as (keyof FeedSource)[])
		if (patch[key] === undefined) delete next[key];
	return finish(
		feed,
		feed.sources.map((s, i) => (i === index ? next : s))
	);
}

export function withCount(feed: Feed, index: number, count: number): Feed {
	return withSource(feed, index, { count: Math.max(1, Math.min(20, Math.round(count))) });
}

export function withTotal(feed: Feed, count: number): Feed {
	return finish(feed, feed.sources, Math.max(1, Math.min(sum(feed.sources), Math.round(count))));
}

export function withoutSource(feed: Feed, index: number): Feed {
	if (feed.sources.length < 2) throw new Error('Keep at least one source.');
	return finish(
		feed,
		feed.sources.filter((_, i) => i !== index)
	);
}

/** Adding keeps the existing sources and their settings; only the new one is appended. */
export function withAdded(feed: Feed, source: FeedSource): Feed {
	const added = { ...source };
	if (feed.presentation === 'gallery' && added.kind === 'posts') added.mediaOnly = true;
	return finish(feed, [...feed.sources, added]);
}

/** Same kind, same index, same settings as when a lookup started: the edit still applies. */
export function sameSource(a: FeedSource | undefined, b: FeedSource | undefined) {
	return !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
}

export const sourceLimit = (feed: Feed) =>
	feed.sources.reduce((n, s) => n + 1 + (s.pins?.length ?? 0), 0) < 8;
