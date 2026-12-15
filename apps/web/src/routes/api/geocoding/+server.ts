import { dev } from '$app/env';
import { PUBLIC_DOMAIN } from '$app/env/public';
import { getPlatform } from '#lib/server/platform.ts';
import { geocoder } from './search.server.ts';
import type { RequestHandler } from './$types';

const search = geocoder();
// Same-origin JSON POST keeps place names out of request URLs and access logs.
export const POST: RequestHandler = ({ request, url, getClientAddress }) => {
	const local = dev && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
	if (!local && url.origin !== URL.parse(PUBLIC_DOMAIN ?? '')?.origin)
		return new Response(null, { status: 403 });
	return search(
		request,
		getClientAddress(),
		local ? undefined : getPlatform().env.RENDER_DB,
		local
	);
};
