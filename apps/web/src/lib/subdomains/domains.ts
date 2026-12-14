import { PUBLIC_DOMAIN } from '$app/env/public';
import { subdomainRoot, subdomainUrl } from './host.ts';
import { nextSiteUrl } from '#lib/website/settings/subdomain-url.ts';

export const DNS_TARGET = 'blento-proxy.fly.dev';
const ownHosts = () => ['blento.app', new URL(PUBLIC_DOMAIN || 'https://atmo.page').hostname];

/** A bare DNS name or its HTTPS origin. Never interpret credentials, ports or paths as a host. */
export function customHost(value: unknown): string | undefined {
	if (typeof value !== 'string') return;
	const host = value
		.trim()
		.toLowerCase()
		.replace(/^https:\/\//, '')
		.replace(/\/$/, '')
		.replace(/\.$/, '');
	const root = subdomainRoot();
	if (
		host.length > 253 ||
		ownHosts().includes(host) ||
		host === DNS_TARGET ||
		host.endsWith('.blento.app') ||
		host === root ||
		host.endsWith(`.${root}`)
	)
		return;
	if (!/^[a-z0-9.-]+$/.test(host) || !/\.[a-z][a-z0-9-]+$/.test(host)) return;
	if (host.split('.').some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))
		return;
	try {
		if (new URL(`https://${host}`).hostname === host) return host;
	} catch {
		/* Invalid internationalized name. */
	}
}

export function canonicalHost(value: unknown) {
	return typeof value === 'string' && /^https:\/\//i.test(value) ? customHost(value) : undefined;
}

/** undefined means no draft edit, null removes the property. */
export function freeCanonical(current: unknown, name?: string) {
	return nextSiteUrl({
		current: typeof current === 'string' ? current : undefined,
		claimed: name ? subdomainUrl(name) : undefined,
		fallback: undefined,
		ownHosts: ownHosts(),
		root: subdomainRoot()
	});
}

export function disconnectedCanonical(current: unknown, domain: string, name?: string) {
	if (canonicalHost(current) !== domain) return;
	return name ? subdomainUrl(name) : null;
}
