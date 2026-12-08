import { siteHost } from '#lib/subdomains/host.ts';

// Nothing per visitor here: every page's HTML is shared (planning/page-cache.md §7.1). Who is
// signed in comes from `/api/session` in the browser, or from a route's own data (the editor).
export async function load({ request }) {
	// Set on custom domains and free subdomains: no sign-in there, links go to the canonical site.
	const customDomain = siteHost(request)?.host;

	return { customDomain };
}
