import type { CardSettings } from '@atmo-dev/kit/page-editor/core';
import { parsePlyrLink } from '@atmo-dev/kit/plyr-data';
import { musicResource } from '../page/cards/music/address.ts';
import type { Element } from './registry.ts';

export const musicCard = (kind: string) =>
	[
		'spotify-list-embed',
		'apple-music-embed',
		'soundcloud-embed',
		'bandcamp-embed',
		'plyr-fm',
		'plyr-fm-collection'
	].includes(kind);

// Kit's general paste handlers can match an address embedded in a query or path.
// Only consult the handler for the provider and resource the link actually points at.
function provider(url: URL, includeVideo: boolean) {
	const { hostname, pathname } = url;
	if (/^(www\.)?plyr\.fm$/.test(hostname)) {
		url.protocol = 'https:';
		url.hostname = 'plyr.fm';
		const link = parsePlyrLink(url.href);
		if (link?.embed) return link.kind === 'track' ? 'plyr-fm' : 'plyr-fm-collection';
	}
	if (
		/^(www\.|m\.)?soundcloud\.com$/.test(hostname) &&
		/^\/[\w-]+\/(sets\/)?[\w-]+\/?$/.test(pathname)
	) {
		url.hostname = 'soundcloud.com';
		url.hash = '';
		return 'soundcloud-embed';
	}
	if (/^[\w-]+\.bandcamp\.com$/.test(hostname) && /^\/(album|track)\/[\w-]+\/?$/.test(pathname))
		return 'bandcamp-embed';
	if (!includeVideo) return;
	const short = /^(www\.)?youtu\.be$/.test(hostname);
	if (short || /^(www\.|m\.|music\.)?youtube\.com$/.test(hostname)) {
		if (!short && pathname === '/watch' && /^\?v=[\w-]{11}(&|$)/.test(url.search))
			return 'youtubeVideo';
		const path = short ? /^\/[\w-]{11}\/?$/ : /^\/(embed|shorts)\/[\w-]{11}\/?$/;
		if (path.test(pathname) && !url.searchParams.has('v')) return 'youtubeVideo';
	}
}

function address(text: string) {
	if (!/^https?:\/\/[^\s\\]+$/i.test(text) || !URL.canParse(text)) return null;
	const url = new URL(text);
	return url.username || url.password ? null : url;
}

/** A supported player only. Replacement must never silently turn music into a plain link. */
export function musicSource(text: string, fitting: readonly Element[], includeVideo = false) {
	const url = address(text);
	if (!url || url.port) return null;
	const resource = musicResource(url);
	const type = resource?.cardType ?? provider(url, includeVideo);
	const element = type && fitting.find((entry) => entry.type.cardType === type);
	const settings = resource?.settings ?? element?.type.create?.fromUrl?.(url);
	return element && settings ? { element, settings: settings as CardSettings } : null;
}

/** Music never promotes an unrelated address to an image upload, feed or other card. */
export function musicLink(text: string, fitting: readonly Element[]) {
	const source = musicSource(text, fitting, true);
	if (source) return source;
	if (!address(text)) return null;
	const link = fitting.find((entry) => entry.type.cardType === 'link');
	return link ? { element: link, settings: { href: text } } : null;
}
