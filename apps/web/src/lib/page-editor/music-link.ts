import type { CardSettings } from '@atmo-dev/kit/page-editor/core';
import { parsePlyrLink } from '@atmo-dev/kit/plyr-data';
import type { Element } from './registry.ts';

// Kit's general paste handlers can match an address embedded in a query or path.
// Only consult the handler for the provider and resource the link actually points at.
function provider(url: URL) {
	const { hostname, pathname } = url;
	if (url.port) return;
	if (hostname === 'plyr.fm') {
		const link = parsePlyrLink(url.href);
		if (link?.embed) return link.kind === 'track' ? 'plyr-fm' : 'plyr-fm-collection';
	}
	if (hostname === 'open.spotify.com' && /^\/(album|playlist)\/[a-zA-Z0-9]+\/?$/.test(pathname))
		return 'spotify-list-embed';
	if (
		/^(embed\.)?music\.apple\.com$/.test(hostname) &&
		/^\/[a-z]{2}\/(album|playlist)\/[^/]+\/[\w.-]+\/?$/.test(pathname)
	)
		return 'apple-music-embed';
	if (/^(www\.)?soundcloud\.com$/.test(hostname) && /^\/[\w-]+\/(sets\/)?[\w-]+\/?$/.test(pathname))
		return 'soundcloud-embed';
	if (/^[\w-]+\.bandcamp\.com$/.test(hostname) && /^\/(album|track)\/[\w-]+\/?$/.test(pathname))
		return 'bandcamp-embed';
	const short = /^(www\.)?youtu\.be$/.test(hostname);
	if (short || /^(www\.|m\.|music\.)?youtube\.com$/.test(hostname)) {
		if (!short && pathname === '/watch' && /^\?v=[\w-]{11}(&|$)/.test(url.search))
			return 'youtubeVideo';
		const path = short ? /^\/[\w-]{11}\/?$/ : /^\/(embed|shorts)\/[\w-]{11}\/?$/;
		if (path.test(pathname) && !url.searchParams.has('v')) return 'youtubeVideo';
	}
}

/** Music never promotes an unrelated address to an image upload, feed or other card. */
export function musicLink(text: string, fitting: readonly Element[]) {
	if (!/^https?:\/\/[^\s\\]+$/i.test(text) || !URL.canParse(text)) return null;
	const url = new URL(text);
	if (url.username || url.password) return null;
	const type = provider(url);
	const element = type && fitting.find((entry) => entry.type.cardType === type);
	const settings = element?.type.create?.fromUrl?.(url);
	if (element && settings) return { element, settings: settings as CardSettings };
	const link = fitting.find((entry) => entry.type.cardType === 'link');
	return link ? { element: link, settings: { href: text } } : null;
}
