import { siteHost } from '#lib/subdomains/host.ts';
import { PUBLIC_DOMAIN } from '$app/env/public';
import { redirect } from '@sveltejs/kit';

export async function load({ locals, request }) {
	if (!locals.did) {
		const customDomain = siteHost(request);
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		// Custom domains and subdomains send people to the canonical site (an allowed origin).
		redirect(303, customDomain ? `${canonical}/login` : '/login', {
			external: [new URL(canonical).origin]
		});
	}
	return { authDid: locals.did };
}
