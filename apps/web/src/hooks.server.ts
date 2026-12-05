import { getPlatform } from '#lib/server/platform.ts';
import type { Handle } from '@sveltejs/kit/hooks';
import { restoreSession } from '#lib/atproto/server/session.ts';
import { isDidBlocked } from '#lib/helpers/moderation.ts';
import { isProbePath } from '#lib/helpers/probe-paths.ts';
import { resolvePublicPage } from '#lib/helpers/public-page-cache.ts';

export const handle: Handle = async ({ event, resolve }) => {
	// Cheap fallback for alternate hosts/proxies that do not pass through the zone WAF.
	if (isProbePath(event.url.pathname)) {
		return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
	}
	if (event.url.pathname === '/healthz' && ['GET', 'HEAD'].includes(event.request.method)) {
		return resolve(event);
	}
	const platform = getPlatform();
	const customDomain = event.request.headers.get('X-Custom-Domain')?.toLowerCase() || undefined;

	const { session, client, did } = await restoreSession(event.cookies, platform.env, customDomain);

	event.locals.session = session;
	event.locals.client = client;
	event.locals.did = did;

	if (isDidBlocked(did)) {
		return new Response('Forbidden', {
			status: 403,
			headers: { 'Cache-Control': 'private, no-store' }
		});
	}

	return resolvePublicPage(event, async () => resolve(event), platform);
};
