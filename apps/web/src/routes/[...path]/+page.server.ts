import { loadSitePage } from '#lib/atmo/page.server.ts';
import { servesSiteAtRoot } from '#lib/atmo/host.ts';
import { error } from '@sveltejs/kit';

// A page of the site on a host that serves one site at `/` (custom domain): /<path>.
// Every route of the app is more specific than this one and wins.
export async function load({ params, request, locals, setHeaders }) {
	if (!servesSiteAtRoot(request)) error(404, 'Not found');
	return loadSitePage({ request, locals, setHeaders, path: `/${params.path}` });
}
