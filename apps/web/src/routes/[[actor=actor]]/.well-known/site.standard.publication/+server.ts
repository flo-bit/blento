import { getPlatform } from '#lib/server/platform.ts';
import { error, text } from '@sveltejs/kit';
import { getActor } from '#lib/helpers/actor.ts';

// The site's standard.site publication: every site has one (`blento.self`), so only the account
// is looked up.
export async function GET({ params, request }) {
	const actor = await getActor({ request, paramActor: params.actor, platform: getPlatform() });
	if (!actor) throw error(404, 'Page not found');
	return text(actor + '/site.standard.publication/blento.self');
}
