import { error } from '@sveltejs/kit';
import { servesSiteAtRoot } from '#lib/atmo/host.ts';
import { trialEnabled } from '#lib/page-editor/trial-enabled.ts';

export function load({ request }) {
	if (!trialEnabled || servesSiteAtRoot(request)) error(404);
	return {};
}
