import { PUBLIC_DOMAIN } from '$app/env/public';
import { subdomainUrl, subdomainsEnabled } from './host';
import { canonicalHost } from './domains.ts';
import { subdomainNameOf } from './resolve';

/**
 * The one public address of a site, for <link rel=canonical>, og:url, share links and feeds:
 * 1. its custom domain, when publication.url names one that is bound to this account;
 * 2. its free subdomain, when it has claimed one;
 * 3. the canonical site's path for the handle.
 */
export async function canonicalSiteUrl({
	platform,
	did,
	handle,
	publicationUrl
}: {
	platform: Readonly<App.Platform> | undefined;
	did: string;
	handle: string | undefined;
	publicationUrl: string | undefined;
}): Promise<string> {
	const site = (PUBLIC_DOMAIN || 'https://atmo.page').replace(/\/$/, '');
	const custom = canonicalHost(publicationUrl);
	if (custom) {
		try {
			if ((await platform?.env?.CUSTOM_DOMAINS?.get(custom)) === did) return `https://${custom}/`;
		} catch (error) {
			console.error('failed to check custom domain', error);
		}
	}
	if (subdomainsEnabled()) {
		const name = await subdomainNameOf(platform, did);
		if (name) return `${subdomainUrl(name)}/`;
	}
	const actor = handle && handle !== 'handle.invalid' ? handle : did;
	return `${site}/${actor}`;
}

/** Public pages live under /p/<actor>, not under the short homepage redirect. */
export async function publishedAddress(
	options: Parameters<typeof canonicalSiteUrl>[0],
	path: string
) {
	const url = new URL(await canonicalSiteUrl(options));
	const domain = url.pathname === '/' ? url.host : undefined;
	const home = domain ? url.origin : `${url.origin}/p${url.pathname}`;
	return { domain, home, page: home + (path === '/' ? '' : path) };
}
