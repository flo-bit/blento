import {
	familyOfSource,
	feedFamily,
	fitPresentation,
	validateFeed,
	type Feed,
	type FeedSource
} from '../page/feed.ts';

// Each inline edit is a whole, valid feed or an error. Nothing partial reaches the page.

const sum = (sources: FeedSource[]) =>
	Math.min(
		50,
		sources.reduce((n, s) => n + s.count, 0)
	);
/** Whether the total follows the sources (no cap of its own). */
const automatic = (feed: Feed) => feed.count >= sum(feed.sources);

/** What a source actually contributes: a single source never shows more than the total. */
export const shownCount = (feed: Feed, index: number) =>
	feed.sources.length === 1
		? Math.min(feed.sources[0].count, feed.count)
		: (feed.sources[index]?.count ?? 0);

function finish(feed: Feed, sources: FeedSource[], count?: number): Feed {
	let total = count ?? (automatic(feed) ? sum(sources) : Math.min(feed.count, sum(sources)));
	total = Math.max(1, total);
	// A lone source has no Total control, so an older or leftover cap becomes its own count.
	// Published output is unchanged: the list showed min(source, total) already.
	if (sources.length === 1 && sources[0].count !== total) {
		const effective = Math.min(sources[0].count, total);
		sources = [{ ...sources[0], count: effective }];
		total = effective;
	}
	const next = validateFeed({ ...feed, sources, count: total });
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
	const n = Math.max(1, Math.min(20, Math.round(count)));
	// A capped single source starts from what it shows, then follows its own count.
	const single = feed.sources.length === 1 ? { ...feed, count: Math.max(feed.count, n) } : feed;
	return withSource(single, index, { count: n });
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

/** Existing per-source caps remain independently editable. New combinations share a limit. */
export function sharedLimit(feed: Feed) {
	return !!feedFamily(feed) && feed.sources.every((s) => s.count === Math.min(20, feed.count));
}
export function withSharedLimit(feed: Feed, count: number) {
	return finish(
		feed,
		feed.sources.map((source) => ({ ...source, count: Math.min(count, 20) })),
		count
	);
}
export function withMedia(feed: Feed, index: number, media: boolean) {
	// Mixed legacy feeds filter media posts. A deliberate single-account switch
	// to Photos instead uses the same image count as a new Photos choice.
	const photos = media && feed.sources.length === 1;
	const changed = withSource(feed, index, {
		mediaOnly: media || undefined,
		photosOnly: photos || undefined
	});
	if (photos && changed.presentation !== 'carousel' && changed.presentation !== 'list')
		changed.presentation = 'gallery';
	return changed;
}
export function addCompatible(feed: Feed, source: FeedSource) {
	if (!feedFamily(feed) || feedFamily(feed) !== familyOfSource(source))
		throw new Error('Choose the same kind of content.');
	return finish(
		feed,
		[...feed.sources, { ...source, count: Math.min(20, feed.count) }],
		feed.count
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
