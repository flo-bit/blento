import { safeHttpUrl } from '@atmo-dev/kit/urls';

/**
 * Where the profile avatar links, as on blento.app: the site's own address (`site.canonicalUrl`,
 * from the legacy publication URL) when it is shown at atmo.page/p/<handle>; the site's home where
 * the site is served at its own root (a custom domain or subdomain), or when it names no address.
 */
export function avatarHref(base: string, canonicalUrl: string | undefined): string {
	const home = base || '/';
	if (!base) return home;
	const url = safeHttpUrl(canonicalUrl);
	return url?.startsWith('https:') ? url.replace(/\/$/, '') : home;
}
