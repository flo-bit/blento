import { safeHttpUrl } from '@atmo-dev/kit/urls';

/**
 * Validates an iframe `src` taken from record data. Only HTTPS URLs on one of `hosts`,
 * optionally under `pathPrefix`, are returned; anything else yields `undefined` so the
 * card renders its fallback instead of the frame.
 */
export function safeEmbedSrc(
	value: unknown,
	{ hosts, pathPrefix }: { hosts: string[]; pathPrefix?: string | RegExp }
): string | undefined {
	const href = safeHttpUrl(value);
	if (!href) return undefined;
	const url = new URL(href);
	if (url.protocol !== 'https:' || !hosts.includes(url.hostname)) return undefined;
	if (typeof pathPrefix === 'string' && !url.pathname.startsWith(pathPrefix)) return undefined;
	if (pathPrefix instanceof RegExp && !pathPrefix.test(url.pathname)) return undefined;
	return href;
}

/**
 * The frame origins of each embed card type (its `csp.frame`, spec §3.5): a frame `src` outside
 * them is never drawn. The kit's core card types declare the same (`FRAMES` in `page-cards`).
 */
export const FRAME_ORIGINS: Readonly<Record<string, readonly string[]>> = {
	youtubeVideo: ['https://www.youtube.com', 'https://www.youtube-nocookie.com'],
	'spotify-list-embed': ['https://open.spotify.com'],
	'apple-music-embed': ['https://embed.music.apple.com'],
	'bandcamp-embed': ['https://bandcamp.com'],
	'soundcloud-embed': ['https://w.soundcloud.com'],
	'plyr-fm': ['https://plyr.fm'],
	'plyr-fm-collection': ['https://plyr.fm'],
	livestreamEmbed: ['https://stream.place']
};

/** `src` when it is an https URL on one of `cardType`'s frame origins, else undefined. */
export function frameSrc(src: unknown, cardType: string): string | undefined {
	const href = safeHttpUrl(src);
	if (!href) return undefined;
	const origin = new URL(href).origin;
	return FRAME_ORIGINS[cardType]?.includes(origin) ? (src as string) : undefined;
}

/** A stored value used as one path segment of a player URL: letters, digits, `-`, `_`, `.`. */
export const segment = (value: unknown): string =>
	typeof value === 'string' && /^[A-Za-z0-9._-]+$/.test(value) && value !== '.' && value !== '..'
		? value
		: '';
