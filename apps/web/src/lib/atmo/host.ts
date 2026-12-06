import { siteHost } from '#lib/subdomains/host.ts';

/**
 * True when this request is for a host that serves one site at `/`: a custom domain or a free
 * subdomain (`siteHost()`). On the canonical host, sites live under `/p/<handle>`.
 */
export function servesSiteAtRoot(request: Request): boolean {
	return !!siteHost(request);
}
