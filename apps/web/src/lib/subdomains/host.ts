import { PUBLIC_SUBDOMAINS, PUBLIC_SUBDOMAIN_ROOT } from '$app/env/public';
import { isValidName } from './rules';

/** Free subdomains are on when PUBLIC_SUBDOMAINS is "true" (the atmo-page Worker). */
export const subdomainsEnabled = () => PUBLIC_SUBDOMAINS === 'true';

/** The parent domain of free subdomains, e.g. `atmo.page`. */
export const subdomainRoot = () => (PUBLIC_SUBDOMAIN_ROOT || 'atmo.page').toLowerCase();

export const subdomainUrl = (name: string) => `https://${name}.${subdomainRoot()}`;

/** Lowercase, without the trailing dot of a fully qualified name (`one.atmo.page.`). */
export const normalizeHost = (hostname: string) => hostname.toLowerCase().replace(/\.$/, '');
export const siteHostname = (url: URL) => normalizeHost(url.hostname);

/** The claimed name for a host like `flo-bit.atmo.page`; undefined for any other host. */
export function subdomainOfHost(hostname: string): string | undefined {
	if (!subdomainsEnabled()) return;
	const suffix = `.${subdomainRoot()}`;
	const host = normalizeHost(hostname);
	if (!host.endsWith(suffix)) return;
	const name = host.slice(0, -suffix.length);
	// One level only (Universal SSL covers one); reserved names (www, api, …) are not sites.
	return isValidName(name) ? name : undefined;
}

/** True for every host under the subdomain root, valid name or not. */
export function isUnderSubdomainRoot(hostname: string): boolean {
	return subdomainsEnabled() && normalizeHost(hostname).endsWith(`.${subdomainRoot()}`);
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
		return { host: normalizeHost(hostname), kind: 'subdomain', name };
	}
	const custom = request.headers.get('X-Custom-Domain')?.toLowerCase();
	if (custom) return { host: custom, kind: 'custom' };
}

/**
 * The same path on the canonical origin. Never `new URL(path, base)`: a path like
 * `//evil.example/x` would be read as protocol-relative and leave the origin (open redirect).
 */
export function onCanonical(canonical: string, pathname: string, search = ''): URL {
	const target = new URL(canonical);
	target.pathname = pathname;
	target.search = search;
	return target;
}
