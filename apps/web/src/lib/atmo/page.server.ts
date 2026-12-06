/** The shared `load` of every route that shows a site through the `page.atmo` renderer. */
import { error } from '@sveltejs/kit';
import type { ActorIdentifier } from '@atcute/lexicons';
import { getActor } from '#lib/helpers/actor.ts';
import { logPageview } from '#lib/helpers/analytics.ts';
import { createCache } from '#lib/helpers/cache.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { loadView } from './view.server.ts';

export async function loadSitePage({
	request,
	locals,
	setHeaders,
	actor: paramActor,
	path
}: {
	request: Request;
	locals: App.Locals;
	setHeaders: (headers: Record<string, string>) => void;
	/** The `<handle>` of `/p/<handle>`; absent where the host serves one site at `/`. */
	actor?: string;
	path: string;
}) {
	const platform = getPlatform();
	const did = await getActor({
		request,
		paramActor: paramActor as ActorIdentifier | undefined,
		platform
	});
	if (!did) error(404, 'Page not found');

	const loaded = await loadView({
		did,
		path,
		base: paramActor ? `/p/${paramActor}` : '',
		cache: createCache(platform),
		platform
	});

	setHeaders({
		'Cache-Control': locals.did
			? 'private, no-store'
			: 'public, s-maxage=60, stale-while-revalidate=600'
	});
	logPageview(platform, {
		did,
		handle: loaded.view.handle,
		page: path === '/' || path === '' ? 'self' : path,
		request
	});
	return { ...loaded.data, atmo: loaded.view };
}
