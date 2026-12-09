import { getPlatform } from '#lib/server/platform.ts';
import { loadData } from '#lib/website/data/load.ts';
import { PUBLIC_DOMAIN } from '$app/env/public';
import { error, redirect } from '@sveltejs/kit';
import { createCache } from '#lib/helpers/cache.ts';
import { getActor } from '#lib/helpers/actor.js';
import { logPageview } from '#lib/helpers/analytics.ts';
import { span } from '#lib/helpers/timing.ts';
import type { LayoutServerLoadEvent } from './$types';

export function load(event: LayoutServerLoadEvent) {
	// `Server-Timing` (hooks.server.ts): SSR is what follows this span.
	return span('load', () => loadPage(event));
}

async function loadPage({ params, request, locals, route, setHeaders }: LayoutServerLoadEvent) {
	const platform = getPlatform();
	const cache = createCache(platform);

	const actor = await span('actor', () =>
		getActor({ request, paramActor: params.actor, platform })
	);

	if (!actor) {
		throw error(404, 'Page not found');
	}

	const data = await loadData(actor, cache, platform);

	const isEditRoute = route.id?.endsWith('/edit') || false;
	const isAnonymous = !locals.did;

	if (isEditRoute && locals.did !== data.did) {
		const customDomain = request.headers.get('X-Custom-Domain');
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		redirect(303, customDomain ? `${canonical}/login` : '/login');
	}

	if (isAnonymous && !isEditRoute) {
		setHeaders({
			'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600'
		});
	} else {
		setHeaders({ 'Cache-Control': 'private, no-store' });
	}

	if (!isEditRoute) {
		logPageview(platform, {
			did: data.did,
			handle: data.handle,
			page: 'self',
			request
		});
	}

	return data;
}
