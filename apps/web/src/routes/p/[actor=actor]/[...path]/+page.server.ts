import { loadSitePage } from '#lib/atmo/page.server.ts';
import { servesSiteAtRoot } from '#lib/atmo/host.ts';
import { error, redirect } from '@sveltejs/kit';

// A site on the canonical host: /p/<handle>, its pages at /p/<handle>/<path>.
export async function load({ params, request, locals, setHeaders }) {
	// Hosts that serve one site at `/` have no /p/ prefix.
	if (servesSiteAtRoot(request)) {
		// `//host` or `/\host` would leave the origin; no page path starts with either.
		if (/^[/\\]/.test(params.path)) error(404, 'Not found');
		redirect(308, `/${params.path}`);
	}
	return loadSitePage({
		request,
		locals,
		setHeaders,
		actor: params.actor,
		path: `/${params.path}`
	});
}
