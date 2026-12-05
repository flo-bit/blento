import { PUBLIC_DOMAIN } from '$app/env/public';
import { error, redirect } from '@sveltejs/kit';
import { getDetailedProfile } from '#lib/atproto/methods.ts';

export async function load({ locals, request }) {
	if (locals.did) {
		const profile = await getDetailedProfile({ did: locals.did }).catch(() => undefined);
		const actor =
			profile?.handle && profile.handle !== 'handle.invalid' ? profile.handle : locals.did;
		const customDomain = request.headers.get('X-Custom-Domain');
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		redirect(303, customDomain ? `${canonical}/${actor}/edit` : `/${actor}/edit`);
	}
}
