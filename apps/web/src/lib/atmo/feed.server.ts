import { resolveGenerated, type BoundItem, type ResolveContext } from '@blento/sources';
import { feedList, type Feed } from '#lib/page/feed.ts';
import type { ListEntry } from '#lib/page/types.ts';

function time(entry: ListEntry) {
	const date =
		entry.kind === 'link'
			? entry.date
			: ((entry.post.record as { createdAt?: string }).createdAt ?? entry.post.indexedAt);
	const parsed = date ? Date.parse(date) : NaN;
	return Number.isFinite(parsed) ? parsed : -Infinity;
}

function key(entry: ListEntry) {
	if (entry.kind === 'post') return entry.post.uri;
	if (entry.internal) return entry.href;
	try {
		return new URL(entry.href).href;
	} catch {
		return entry.href;
	}
}

/** Each source shares this render's cache, dependency recorder and request budget. */
export async function resolveFeed(
	feed: Feed,
	ctx: ResolveContext,
	itemPage: string | undefined,
	render: (item: BoundItem) => Promise<ListEntry | undefined>
): Promise<ListEntry[]> {
	const batches = await Promise.all(
		feed.sources.map(async (source, i) => {
			try {
				// 'upcoming' cuts soonest first and an RSS feed need not be chronological.
				// Read their bounded windows, then apply the requested counts after sorting.
				const limit = source.kind === 'events' ? 100 : source.kind === 'rss' ? 50 : source.count;
				const primary =
					i === 0 &&
					source.kind === 'blog' &&
					(!source.publication || source.publication.startsWith(`at://${ctx.ownerDid}/`));
				const native = feedList(
					{ ...source, count: limit },
					undefined,
					primary ? itemPage : undefined
				);
				const { items } = await resolveGenerated(native as never, ctx);
				const rows = await Promise.all(
					items.map(async (item) => {
						const entry = await render(item);
						if (!entry) return;
						return {
							entry,
							time: time(entry),
							uri: item.kind === 'record' ? item.record.uri : undefined,
							source
						};
					})
				);
				return rows.filter((row) => row !== undefined);
			} catch {
				return [];
			}
		})
	);
	const used = new Map<Feed['sources'][number], number>();
	const seen = new Set<string>();
	const entries: ListEntry[] = [];
	for (const { entry, uri, source } of batches.flat().sort((a, b) => b.time - a.time)) {
		const n = used.get(source) ?? 0;
		if (n >= source.count) continue;
		const id = key(entry);
		if (seen.has(id) || (uri && seen.has(uri))) continue;
		seen.add(id);
		if (uri) seen.add(uri);
		used.set(source, n + 1);
		entries.push(entry);
		if (entries.length === feed.count) break;
	}
	return entries;
}
