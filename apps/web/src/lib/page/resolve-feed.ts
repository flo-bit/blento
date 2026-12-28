import {
	resolveGenerated,
	resolveSource,
	type BoundItem,
	type ResolveContext
} from '@blento/sources';
import type { PostView } from '@atcute/bluesky/types/app/feed/defs';
import { channelEntry, isChannelFeed } from './youtube-channel.ts';
import { toFitPost } from './cards/fit/adapt.ts';
import { feedList, photoLimit, type Feed } from './feed.ts';
import type { FeedEvents, ListEntry } from './types.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined);
const web = (value: unknown) => {
	const href = str(value);
	return href && href.length <= 2048 && /^https:\/\/[^\s"'<>]+$/i.test(href) ? href : undefined;
};
/** A document's cover, through the public image CDN (only for a blob of the repo itself). */
export function cover(repo: string, value: unknown) {
	const link = obj(obj(value).ref).$link;
	if (obj(value).$type !== 'blob' || typeof link !== 'string' || !/^b[a-z2-7]{20,100}$/.test(link))
		return;
	if (!/^did:[a-z]+:[a-zA-Z0-9._:%-]{1,2000}$/.test(repo)) return;
	return `https://cdn.bsky.app/img/feed_thumbnail/plain/${repo}/${link}@jpeg`;
}

/** The editor and published lists share the conversion, including post labels and embeds. */
export async function listEntry(
	entry: BoundItem,
	compact: boolean,
	documentUrl: (value: Data) => Promise<string | undefined>,
	itemHref?: (page: string, rkey: string) => string | undefined
): Promise<ListEntry | undefined> {
	if (entry.kind === 'item') {
		const item = obj(entry.value);
		const post = obj(item.post).uri ? obj(item.post) : item;
		if (str(post.uri)?.includes('/app.bsky.feed.post/') && post.record && post.author) {
			return { kind: 'post', post: post as unknown as PostView };
		}
		const href = str(item.url) ?? str(item.link) ?? str(item.html_url);
		const title = str(item.title) ?? str(item.name) ?? str(item.login);
		if (href && title && /^https?:\/\//.test(href))
			return {
				kind: 'link',
				href,
				title,
				description: compact ? undefined : str(item.summary),
				date: str(item.publishedAt) ?? str(item.date),
				...(web(item.image) && { image: web(item.image) })
			};
		return;
	}
	const value = obj(entry.record.value);
	const description = compact ? undefined : str(value.description);
	if (entry.record.collection === 'community.lexicon.calendar.event') {
		const title = str(value.name);
		if (!title) return;
		return {
			kind: 'link',
			href: `https://atmo.rsvp/p/${entry.record.repo}/e/${entry.record.rkey}`,
			title,
			description,
			date: str(value.startsAt)
		};
	}
	if (entry.record.collection !== 'site.standard.document') return;
	const internal = entry.itemPage
		? itemHref?.(entry.itemPage.page, entry.itemPage.rkey)
		: undefined;
	const href = internal ?? (await documentUrl(value));
	if (!href) return;
	return {
		kind: 'link',
		href,
		internal: !!internal,
		title: str(value.title) ?? 'Untitled',
		description,
		date: str(value.publishedAt),
		...(cover(entry.record.repo, value.coverImage) && {
			image: cover(entry.record.repo, value.coverImage)
		})
	};
}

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
	render: (item: BoundItem) => Promise<ListEntry | undefined>,
	defer?: (events: FeedEvents) => void,
	{ unavailable, guest }: { unavailable?: () => void; guest?: boolean } = {}
): Promise<ListEntry[]> {
	// Pins occupy slots in both limits. They stay visible after the event,
	// unlike the automatic upcoming list, until the author unpins them.
	const events = feed.sources.find((s) => s.kind === 'events');
	const pins = Promise.all(
		(events?.pins ?? []).map(async (uri) => {
			try {
				const result = await resolveSource({ $type: 'page.atmo.content#recordRef', uri }, ctx);
				if (result.status === 'unavailable' || result.data.uri !== uri) {
					unavailable?.();
					return;
				}
				const entry = await render({ kind: 'record', record: result.data });
				if (entry && events) return { entry, uri, source: events };
			} catch {
				// A missing pin must not suppress the rest of the feed.
			}
		})
	);
	const photos = photoLimit(feed);
	const batches = await Promise.all(
		feed.sources.map(async (source, i) => {
			if (guest && !source.authorDid && !source.publication && !source.url) return [];
			try {
				// 'upcoming' cuts soonest first and an RSS feed need not be chronological.
				// Read their bounded windows, then apply the requested counts after sorting.
				const originals = source.kind === 'posts' && source.originalsOnly === true;
				const limit =
					source.kind === 'events'
						? 100
						: source.kind === 'rss'
							? 50
							: photos || originals
								? 20
								: source.count;
				const primary =
					i === 0 &&
					source.kind === 'blog' &&
					(!source.publication || source.publication.startsWith(`at://${ctx.ownerDid}/`));
				const native = feedList(
					{ ...source, count: limit },
					undefined,
					primary ? itemPage : undefined
				);
				const { items, status } = await resolveGenerated(native as never, ctx);
				if (status === 'unavailable') unavailable?.();
				const rows = await Promise.all(
					items.map(async (item) => {
						const rendered = await render(item);
						const entry =
							rendered && source.kind === 'rss' && isChannelFeed(source.url)
								? channelEntry(rendered)
								: rendered;
						if (!entry) return;
						if (originals) {
							if (entry.kind !== 'post' || (item.kind === 'item' && obj(item.value).reason)) return;
							const did = source.authorDid ?? ctx.ownerDid;
							const post = entry.post;
							const fit = toFitPost(post);
							if (
								!fit ||
								fit.sensitive ||
								post.author.did !== did ||
								!post.uri.startsWith(`at://${did}/app.bsky.feed.post/`) ||
								obj(post.record).reply
							)
								return;
						}
						if (
							photos &&
							(entry.kind !== 'post' ||
								!toFitPost(entry.post)?.embeds?.some(
									(embed) => embed.type === 'images' && embed.images.length
								))
						)
							return;
						const end =
							item.kind === 'record' && source.kind === 'events'
								? (item.record.value as { endsAt?: unknown }).endsAt
								: undefined;
						return {
							entry,
							endsAt: typeof end === 'string' ? end : undefined,
							time: time(entry),
							uri: item.kind === 'record' ? item.record.uri : undefined,
							source
						};
					})
				);
				return rows.filter((row) => row !== undefined);
			} catch {
				unavailable?.();
				return [];
			}
		})
	);
	const used = new Map<Feed['sources'][number], number>();
	const seen = new Set<string>();
	const entries: ListEntry[] = [];
	const soonest = feed.sources.length === 1 && events?.soonest;
	const ordered = batches.flat().sort((a, b) => (soonest ? a.time - b.time : b.time - a.time));
	// Stored pages deliberately read a clock-independent window. Keep insertion
	// positions, not another copy of all the posts, for the browser's time cut.
	const candidates: FeedEvents['candidates'] = [];
	for (const row of [...(await pins).filter((pin) => pin !== undefined), ...ordered]) {
		const { entry, uri, source } = row;
		const n = used.get(source) ?? 0;
		if (n >= source.count) continue;
		const id = key(entry);
		if (seen.has(id) || (uri && seen.has(uri))) continue;
		if (defer && ctx.keepPast && source === events && 'endsAt' in row && entry.kind === 'link') {
			candidates.push({ index: entries.length, entry, endsAt: row.endsAt });
			continue;
		}
		seen.add(id);
		if (uri) seen.add(uri);
		used.set(source, n + 1);
		entries.push(entry);
		if (entries.length === feed.count) break;
	}
	if (events && candidates.length)
		defer?.({ candidates, limit: events.count - (used.get(events) ?? 0), total: feed.count });
	return entries;
}
