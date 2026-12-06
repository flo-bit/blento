import { siteHost } from '#lib/subdomains/host.ts';

export async function load({ request, locals }) {
	// Set on custom domains and free subdomains: no sign-in there, links go to the canonical site.
	const customDomain = siteHost(request)?.host;

	return {
		customDomain,
		authDid: locals.did
	};
}
