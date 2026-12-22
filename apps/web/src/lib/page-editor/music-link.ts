import type { CardSettings } from '@atmo-dev/kit/page-editor/core';
import { parsePlyrLink } from '@atmo-dev/kit/plyr-data';
import { videoSource, unlistedVimeo } from '../page/video-link.ts';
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
function provider(url: URL) {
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
}

function address(text: string) {
	if (!/^https?:\/\/[^\s\\]+$/i.test(text) || !URL.canParse(text)) return null;
	const url = new URL(text);
	return url.username || url.password ? null : url;
}

/** A supported player only. Replacement must never silently turn music into a plain link. */
export function musicSource(text: string, fitting: readonly Element[]) {
	const url = address(text);
	if (!url || url.port) return null;
	const resource = musicResource(url);
	const type = resource?.cardType ?? provider(url);
	const element = type && fitting.find((entry) => entry.type.cardType === type);
	const settings = resource?.settings ?? element?.type.create?.fromUrl?.(url);
	return element && settings ? { element, settings: settings as CardSettings } : null;
}

/** Music never promotes an unrelated address to an image upload, feed or other card. */
export function musicLink(text: string, fitting: readonly Element[]) {
	const source = musicSource(text, fitting);
	if (source) return source;
	const url = address(text);
	if (!url || unlistedVimeo(url)) return null;
	const video = videoSource(text);
	if (video?.cardType === 'youtubeVideo') {
		const element = fitting.find((entry) => entry.type.cardType === video.cardType);
		if (element) return { element, settings: video.settings };
	}
	const link = fitting.find((entry) => entry.type.cardType === 'link');
	return link ? { element: link, settings: { href: text } } : null;
}
