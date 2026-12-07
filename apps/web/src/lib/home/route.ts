import { servesSiteAtRoot } from '#lib/atmo/host.ts';

/**
 * Whether a request for the site route is the product homepage: `/` on the canonical host of a
 * deployment that has one (PUBLIC_HOMEPAGE=1, atmo.page). Custom domains, subdomains, `/<handle>`
 * and the editor keep their site; blento.app (no flag) keeps showing PUBLIC_HANDLE's site at `/`.
 */
export function showsHomepage({
	PUBLIC_HOMEPAGE,
	isEditRoute,
	actor,
	request
}: {
	PUBLIC_HOMEPAGE?: string;
	isEditRoute: boolean;
	actor?: string;
	request: Request;
}): boolean {
	return PUBLIC_HOMEPAGE === '1' && !isEditRoute && !actor && !servesSiteAtRoot(request);
}
