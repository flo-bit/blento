import { PUBLIC_SUBDOMAINS, PUBLIC_SUBDOMAIN_ROOT } from '$app/env/public';
import { isValidName } from './rules';

/** Free subdomains are on when PUBLIC_SUBDOMAINS is "true" (the atmo-page Worker). */
export const subdomainsEnabled = () => PUBLIC_SUBDOMAINS === 'true';

/** The parent domain of free subdomains, e.g. `atmo.page`. */
export const subdomainRoot = () => (PUBLIC_SUBDOMAIN_ROOT || 'atmo.page').toLowerCase();

export const subdomainUrl = (name: string) => `https://${name}.${subdomainRoot()}`;

/** The claimed name for a host like `flo-bit.atmo.page`; undefined for any other host. */
export function subdomainOfHost(hostname: string): string | undefined {
	if (!subdomainsEnabled()) return;
	const suffix = `.${subdomainRoot()}`;
	const host = hostname.toLowerCase().replace(/\.$/, '');
	if (!host.endsWith(suffix)) return;
	const name = host.slice(0, -suffix.length);
	// One level only (Universal SSL covers one); reserved names (www, api, …) are not sites.
	return isValidName(name) ? name : undefined;
}

/** True for every host under the subdomain root, valid name or not. */
export function isUnderSubdomainRoot(hostname: string): boolean {
	return subdomainsEnabled() && hostname.toLowerCase().endsWith(`.${subdomainRoot()}`);
}

export type SiteHost = { host: string; kind: 'custom' | 'subdomain'; name?: string };

/**
 * The site a request is for when it is not on the canonical origin: a free subdomain (from the
 * Host, served by this Worker directly) or a custom domain (from the Fly proxy's X-Custom-Domain
 * header). On a subdomain host the header is ignored, so a request cannot pose as another site.
 */
export function siteHost(request: Request): SiteHost | undefined {
	const hostname = new URL(request.url).hostname;
	if (isUnderSubdomainRoot(hostname)) {
		const name = subdomainOfHost(hostname);
		// Any other host under the root (www, a.b, an invalid label) maps to nothing.
		return { host: hostname.toLowerCase(), kind: 'subdomain', name };
	}
	const custom = request.headers.get('X-Custom-Domain')?.toLowerCase();
	if (custom) return { host: custom, kind: 'custom' };
}
