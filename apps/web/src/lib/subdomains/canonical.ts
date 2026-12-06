import { PUBLIC_DOMAIN } from '$app/env/public';
import { subdomainRoot, subdomainUrl, subdomainsEnabled } from './host';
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
	const site = PUBLIC_DOMAIN || 'https://blento.app';
	const custom = customDomainOf(publicationUrl, site);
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

function customDomainOf(url: string | undefined, site: string): string | undefined {
	try {
		const { protocol, hostname } = new URL(url ?? '');
		const host = hostname.toLowerCase();
		if (protocol !== 'https:' || host === new URL(site).hostname) return;
		if (host === 'blento.app' || host === subdomainRoot() || host.endsWith(`.${subdomainRoot()}`)) {
			return;
		}
		return host;
	} catch {
		return;
	}
}
