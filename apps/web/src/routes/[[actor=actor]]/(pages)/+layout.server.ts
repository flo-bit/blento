import { getPlatform } from '#lib/server/platform.ts';
import { loadData } from '#lib/website/data/load.ts';
import { PUBLIC_DOMAIN } from '$app/env/public';
import { error, redirect } from '@sveltejs/kit';
import { createCache } from '#lib/helpers/cache.ts';
import { getActor } from '#lib/helpers/actor.js';
import { logPageview } from '#lib/helpers/analytics.ts';

export async function load({ params, request, locals, route, setHeaders }) {
	const platform = getPlatform();
	const cache = createCache(platform);

	const actor = await getActor({ request, paramActor: params.actor, platform });

	if (!actor) {
		throw error(404, 'Page not found');
	}

	const data = await loadData(actor, cache, params.page, platform);

	const isEditRoute = route.id?.endsWith('/edit') || false;
	const isInteractiveRoute = isEditRoute || route.id?.endsWith('/copy') || false;
	const isAnonymous = !locals.did;

	if (isEditRoute && locals.did !== data.did) {
		const customDomain = request.headers.get('X-Custom-Domain');
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		redirect(303, customDomain ? `${canonical}/login` : '/login');
	}

	if (isAnonymous && !isInteractiveRoute) {
		setHeaders({
			'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600'
		});
	} else {
		setHeaders({ 'Cache-Control': 'private, no-store' });
	}

	if (!isInteractiveRoute) {
		logPageview(platform, {
			did: data.did,
			handle: data.handle,
			page: params.page ?? 'self',
			request
		});
	}

	return data;
}
