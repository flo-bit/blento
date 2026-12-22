import { publicVideoUrl, youtubeId } from './video-link.ts';
import type { Feed } from './feed.ts';
import type { ListEntry } from './types.ts';

const channelId = /^UC[\w-]{22}$/;
const feedPrefix = 'https://www.youtube.com/feeds/videos.xml?channel_id=';
export const channelFeed = (id: string) => (channelId.test(id) ? feedPrefix + id : undefined);

/** Never send free-form pasted URLs upstream. Only a public handle needs a lookup. */
export function youtubeChannel(input: string): { id: string } | { handle: string } | undefined {
	const url = publicVideoUrl(input);
	if (!url || !/^(?:www\.|m\.)?youtube\.com$/.test(url.hostname)) return;
	const { pathname, searchParams } = url;
	if (pathname === '/feeds/videos.xml') {
		const ids = searchParams.getAll('channel_id');
		if (ids.length === 1 && channelId.test(ids[0])) return { id: ids[0] };
		return;
	}
	const path = pathname.replace(/\/(?:videos|shorts|streams|featured)\/?$/, '').replace(/\/$/, '');
	const id = /^\/channel\/(UC[\w-]{22})$/.exec(path)?.[1];
	if (id) return { id };
	const handle = /^\/@([A-Za-z0-9_.-]{1,30})$/.exec(path)?.[1];
	if (handle && /[A-Za-z0-9]/.test(handle)) return { handle };
}

export type ChannelLayout = 'grid' | 'carousel' | 'latest';
export function channelVideos(id: string, layout: ChannelLayout): Feed {
	const url = channelFeed(id);
	if (!url) throw new Error('Invalid channel ID');
	const count = layout === 'latest' ? 1 : 6;
	return {
		sources: [{ kind: 'rss', url, count }],
		count,
		presentation: layout === 'latest' ? 'featured' : layout
	};
}

export function isChannelFeed(url?: string) {
	return !!url?.startsWith(feedPrefix) && channelId.test(url.slice(feedPrefix.length));
}

/** A saved playlist or uncanonicalized channel is still video content. Do not
 * change how an older generic RSS binding resolves its links. */
export function isVideoFeed(url?: string) {
	if (!url || !URL.canParse(url)) return false;
	const parsed = new URL(url);
	return (
		parsed.pathname === '/feeds/videos.xml' &&
		/^(?:(?:www|m|music)\.)?youtube\.com$/.test(parsed.hostname)
	);
}

export function hasChannelPoster(entry: Extract<ListEntry, { kind: 'link' }>) {
	const id = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(entry.href)?.[1];
	return !!id && entry.image === poster(id);
}
const poster = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** The reader can omit media:thumbnail. Derive a trusted poster from the validated watch link
 * even when the feed supplies a different image, summary or tracking parameters. */
export function channelEntry(entry: ListEntry): ListEntry | undefined {
	if (entry.kind !== 'link') return;
	const url = publicVideoUrl(entry.href);
	const id = url && youtubeId(url);
	if (!id) return;
	return {
		kind: 'link',
		title: entry.title,
		date: entry.date,
		href: `https://www.youtube.com/watch?v=${id}`,
		image: poster(id)
	};
}
