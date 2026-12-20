import { siteHost } from '#lib/subdomains/host.ts';
import { PUBLIC_DOMAIN } from '$app/env/public';
import { redirect } from '@sveltejs/kit';
import { RELOGIN_COOKIE } from '#lib/atproto/server/oauth.ts';
import { getDetailedProfile } from '#lib/atproto/methods.ts';
import { publishFragment } from '#lib/page-editor/publish-intent.ts';

export async function load({ locals, request, cookies, url }) {
	const signedOutByUpdate = cookies.get(RELOGIN_COOKIE) === '1';
	if (signedOutByUpdate) cookies.delete(RELOGIN_COOKIE, { path: '/' });

	if (locals.did) {
		const profile = await getDetailedProfile({ did: locals.did }).catch(() => undefined);
		const actor =
			profile?.handle && profile.handle !== 'handle.invalid' ? profile.handle : locals.did;
		const customDomain = siteHost(request);
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		// Custom domains and subdomains send people to the canonical site (an allowed origin).
		const intent = customDomain ? '' : publishFragment(url.searchParams, locals.did);
		redirect(303, customDomain ? `${canonical}/${actor}/edit` : `/${actor}/edit${intent}`, {
			external: [new URL(canonical).origin]
		});
	}

	return { signedOutByUpdate };
}
