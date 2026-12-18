import { error } from '@sveltejs/kit';
import type { Did } from '@atcute/lexicons';
import { getActor } from '#lib/helpers/actor.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { serveShareCard } from '#lib/og/serve.server.ts';
import type { RequestHandler } from './$types';

/** A page's share card (`lib/og/serve.server.ts`). `?p=` is the page's path on the site. */
export const GET: RequestHandler = async ({ params, request, url }) => {
	const platform = getPlatform();
	const did = await getActor({ request, paramActor: params.actor, platform, blockBoth: false });
	if (!did) error(404, 'Page not found');
	const path = url.searchParams.get('p') ?? '/';
	if (!path.startsWith('/') || path.length > 512) error(400, 'Invalid path');
	return serveShareCard({ request, did: did as Did, path, platform });
};

export const HEAD = GET;
