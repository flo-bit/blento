import { getPlatform } from '#lib/server/platform.ts';
import { loadData } from '#lib/website/data/load.ts';
import { createCache } from '#lib/helpers/cache.ts';
import { error } from '@sveltejs/kit';
import { text } from '@sveltejs/kit';
import { getActor } from '#lib/helpers/actor.ts';

export async function GET({ params, request }) {
	const platform = getPlatform();
	const cache = createCache(platform);

	const actor = await getActor({ request, paramActor: params.actor, platform });

	if (!actor) {
		throw error(404, 'Page not found');
	}

	const data = await loadData(actor, cache, params.page, platform);

	if (!data.publication) throw error(300);

	return text(data.did + '/site.standard.publication/blento.self');
}
