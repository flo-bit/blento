import { PUBLIC_DOMAIN } from '$app/env/public';
import { redirect } from '@sveltejs/kit';
import { RELOGIN_COOKIE } from '#lib/atproto/server/oauth.ts';
import { getDetailedProfile } from '#lib/atproto/methods.ts';

export async function load({ locals, request, cookies }) {
	const signedOutByUpdate = cookies.get(RELOGIN_COOKIE) === '1';
	if (signedOutByUpdate) cookies.delete(RELOGIN_COOKIE, { path: '/' });

	if (locals.did) {
		const profile = await getDetailedProfile({ did: locals.did }).catch(() => undefined);
		const actor =
			profile?.handle && profile.handle !== 'handle.invalid' ? profile.handle : locals.did;
		const customDomain = request.headers.get('X-Custom-Domain');
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		redirect(303, customDomain ? `${canonical}/${actor}/edit` : `/${actor}/edit`);
	}

	return { signedOutByUpdate };
}
