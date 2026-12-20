import { json } from '@sveltejs/kit';
import { canonicalSiteUrl } from '#lib/subdomains/canonical.ts';
import { customHost } from '#lib/subdomains/domains.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { siteHost } from '#lib/subdomains/host.ts';

// Only when the owner opens Share. A record's canonical URL is a hint, not proof
// that the address belongs to the site. Check the same bindings as the editor.
export async function GET({ request, locals, url }) {
	const headers = { 'Cache-Control': 'private, no-store' };
	const did = locals.did;
	if (!did || request.headers.get('x-expected-did') !== did || siteHost(request))
		return json(null, { headers, status: 403 });
	const host = customHost(url.searchParams.get('host'));
	const address = await canonicalSiteUrl({
		platform: getPlatform(),
		did,
		handle: undefined,
		publicationUrl: host ? `https://${host}` : undefined
	});
	// No registered address: use the published handle and path in the browser.
	return json(new URL(address).pathname === '/' ? address : null, { headers });
}
