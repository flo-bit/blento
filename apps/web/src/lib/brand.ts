import { PUBLIC_DOMAIN, PUBLIC_SUBDOMAINS, PUBLIC_SUBDOMAIN_ROOT } from '$app/env/public';

/**
 * The product's name and address, in one place. The homepage reads them from here.
 */
const url = (PUBLIC_DOMAIN || 'https://atmo.page').replace(/\/$/, '');

export const BRAND = {
	name: 'atmo.page',
	/** Canonical origin, without a trailing slash. */
	url,
	/** Host as shown to people. */
	domain: new URL(url).host,
	/** Parent domain of the free addresses, `<name>.atmo.page`. */
	pages: (PUBLIC_SUBDOMAIN_ROOT || 'atmo.page').toLowerCase(),
	/** Whether free addresses can be claimed on this deployment. */
	subdomains: PUBLIC_SUBDOMAINS === 'true',
	tagline: 'Make a page. Or a whole site.',
	description:
		'A grid of cards, a list of links, a long page, or a whole site with a blog. Free, and saved in your own Bluesky account.',
	source: 'https://github.com/flo-bit/blento'
} as const;
