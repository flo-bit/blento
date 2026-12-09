/** The shared `load` of every route that shows a site through the `page.atmo` renderer. */
import { error } from '@sveltejs/kit';
import { dev } from '$app/env';
import { THEME_PREVIEW } from '$app/env/private';
import type { ActorIdentifier } from '@atcute/lexicons';
import { getActor } from '#lib/helpers/actor.ts';
import { pageviewHeader } from '#lib/helpers/pageview.ts';
import { createCache } from '#lib/helpers/cache.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { span } from '#lib/helpers/timing.ts';
import { loadView } from './view.server.ts';
import { summary } from './deps.server.ts';
import { isInternal, report, wantsNotFound } from './store/internal.ts';
import { siteLinks } from './store/links.ts';

export function loadSitePage(options: Parameters<typeof loadPage>[0]) {
	// `Server-Timing` (hooks.server.ts): SSR is what follows this span.
	return span('load', () => loadPage(options));
}

async function loadPage({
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
	const did = await span('actor', () =>
		getActor({
			request,
			paramActor: paramActor as ActorIdentifier | undefined,
			platform
		})
	);
	if (!did) error(404, 'Page not found');
	// A render for the page store: which site it is (store/render.ts refuses any other DID).
	report(request, { did });
	if (wantsNotFound(request)) error(404, 'Page not found');

	const loaded = await loadView({
		did,
		path,
		base: paramActor ? `/p/${paramActor}` : '',
		cache: createCache(platform),
		platform,
		// `?preset=minimal-1`: the page in another preset, to look at the presets without an editor.
		preset:
			dev || THEME_PREVIEW === '1' ? new URL(request.url).searchParams.get('preset') : undefined,
		// A store render of the home page: the site's paths, for its not-found copy.
		routes: isInternal(request) && (path === '/' || path === '')
	});

	locals.themeCss = loaded.view.theme.css;
	// What this render depends on (planning/page-cache.md §2). Logged only, until the page store
	// keeps it; in development also as a header, to look at.
	if (loaded.render && isInternal(request)) {
		console.log(`render deps ${did} ${path}: ${summary(loaded.render)}`);
		// What it read and the site's own links (store/render.ts).
		report(request, {
			did,
			...loaded.render,
			links: siteLinks(loaded.view),
			canonical: loaded.view.canonical,
			...(loaded.routes ? { routes: loaded.routes } : {})
		});
	} else if (loaded.render && dev) {
		setHeaders({ 'x-atmo-deps': summary(loaded.render) });
	}
	// The same page for every visitor, signed in or not (planning/page-cache.md §7.1).
	setHeaders({
		'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600',
		// Counted where the page is served (hooks.server.ts), cached copies included.
		...pageviewHeader({
			did,
			handle: loaded.view.handle,
			page: path === '/' || path === '' ? 'self' : path
		})
	});
	return { ...loaded.data, atmo: loaded.view };
}
