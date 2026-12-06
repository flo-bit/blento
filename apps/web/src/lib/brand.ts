import { PUBLIC_DOMAIN } from '$app/env/public';

/**
 * The product's name and address, in one place: the name and domain may change
 * (blento.app or atmo.page). App pages and the homepage read them from here.
 */
const url = (PUBLIC_DOMAIN || 'https://blento.app').replace(/\/$/, '');

export const BRAND = {
	name: 'blento',
	/** Canonical origin, without a trailing slash. */
	url,
	/** Host as shown to people, e.g. in `blento.app/you`. */
	domain: new URL(url).host,
	tagline: 'Your own website, the fun way',
	description:
		'Build a personal page out of cards: links, photos, your posts, music, events, games. Free, and saved in your own Bluesky account.',
	source: 'https://github.com/flo-bit/blento'
} as const;
