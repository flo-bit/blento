import { getPlatform } from '#lib/server/platform.ts';
import { loadData } from '#lib/website/data/load.ts';
import { PUBLIC_DOMAIN } from '$app/env/public';
import { error, redirect } from '@sveltejs/kit';
import { createCache } from '#lib/helpers/cache.ts';
import { getActor } from '#lib/helpers/actor.js';
import { logPageview } from '#lib/helpers/analytics.ts';
import type { ActorIdentifier } from '@atcute/lexicons';

type PageEvent = {
	params: { actor?: ActorIdentifier };
	request: Request;
	locals: App.Locals;
	route: { id: string | null };
	setHeaders: (headers: Record<string, string>) => void;
};

/** Anonymous visitors get a shared, briefly cached page; anyone signed in gets their own. */
export function setPageCacheHeaders(
	event: Pick<PageEvent, 'locals' | 'setHeaders'>,
	shared = true
) {
	event.setHeaders({
		'Cache-Control':
			shared && !event.locals.did
				? 'public, s-maxage=60, stale-while-revalidate=600'
				: 'private, no-store'
	});
}

/** A person's page (or its editor): `/<actor>`, and `/` on a custom domain or a self-hosted site. */
export async function loadActorPage({ params, request, locals, route, setHeaders }: PageEvent) {
	const platform = getPlatform();
	const cache = createCache(platform);

	const actor = await getActor({ request, paramActor: params.actor, platform });

	if (!actor) {
		throw error(404, 'Page not found');
	}

	const data = await loadData(actor, cache, platform);

	const isEditRoute = route.id?.endsWith('/edit') || false;

	if (isEditRoute && locals.did !== data.did) {
		const customDomain = request.headers.get('X-Custom-Domain');
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		redirect(303, customDomain ? `${canonical}/login` : '/login');
	}

	setPageCacheHeaders({ locals, setHeaders }, !isEditRoute);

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
