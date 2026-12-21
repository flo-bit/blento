import { isDid } from '@atcute/lexicons/syntax';
import { isChannelFeed } from '../page/youtube-channel.ts';
import type { FeedSource } from '../page/feed.ts';

export const appNames: Record<FeedSource['kind'], string> = {
	posts: 'Bluesky',
	blog: 'Articles',
	events: 'Events',
	rss: 'RSS'
};

/** What is already known about a source's identity, from lookups that may still be running. */
export type Known = {
	ownerHandle?: string;
	handles?: Record<string, string | undefined>;
	publications?: Record<string, string | undefined>;
};

const handleOk = (handle?: string) =>
	!!handle && handle !== 'handle.invalid' && !isDid(handle) ? handle : undefined;

function host(url?: string) {
	try {
		return url ? new URL(url).hostname.replace(/^www\./, '') || undefined : undefined;
	} catch {
		return undefined;
	}
}

/** A short, human name for one source. Never a DID or an AT URI: falls back to the app name. */
export function sourceLabel(source: FeedSource, known: Known = {}): string {
	switch (source.kind) {
		case 'posts': {
			if (source.authorDid === undefined) {
				const own = handleOk(known.ownerHandle);
				return own ? `@${own}` : 'My posts';
			}
			const handle = handleOk(known.handles?.[source.authorDid]);
			return handle ? `@${handle}` : appNames.posts;
		}
		case 'blog': {
			if (!source.publication) return 'My articles';
			const name = known.publications?.[source.publication]?.trim();
			return name || appNames.blog;
		}
		case 'rss':
			return isChannelFeed(source.url)
				? `YouTube · ${source.url?.slice(-6)}`
				: (host(source.url) ?? appNames.rss);
		case 'events':
			return source.pins?.length && !source.count ? 'Pinned events' : appNames.events;
	}
}

/** The trigger's visible text: one source's name, or how many there are. */
export function sourcesLabel(sources: FeedSource[], known: Known = {}) {
	return sources.length === 1 ? sourceLabel(sources[0], known) : `${sources.length} sources`;
}

/** The trigger's accessible name, which names every source. */
export function sourcesDescription(sources: FeedSource[], known: Known = {}) {
	const names = sources.map((s) => {
		const label = sourceLabel(s, known);
		return label === appNames[s.kind] ? label : `${appNames[s.kind]} ${label}`;
	});
	return `${sources.length === 1 ? 'Source' : 'Sources'}: ${names.join(', ')}`;
}

/** One app logo per kind, in source order. */
export function sourceKinds(sources: FeedSource[]) {
	return [...new Set(sources.map((s) => s.kind))];
}

/** The repo of an AT URI, for looking up a publication's owner. */
export function repoOf(uri?: string) {
	const repo = uri?.split('/')[2];
	return repo && isDid(repo) ? repo : undefined;
}
