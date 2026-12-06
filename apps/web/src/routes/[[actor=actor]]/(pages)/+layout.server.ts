import { siteHost } from '#lib/subdomains/host.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { loadData } from '#lib/website/data/load.ts';
import { PUBLIC_DOMAIN, PUBLIC_HANDLE, PUBLIC_LEGACY_VIEW } from '$app/env/public';
import { error, redirect } from '@sveltejs/kit';
import { createCache } from '#lib/helpers/cache.ts';
import { getActor } from '#lib/helpers/actor.js';
import { logPageview } from '#lib/helpers/analytics.ts';
import { canonicalSiteUrl } from '#lib/subdomains/canonical.ts';
import { loadSitePage } from '#lib/atmo/page.server.ts';
import { servesSiteAtRoot } from '#lib/atmo/host.ts';
import type { AtmoView } from '#lib/atmo/types.ts';
import type { WebsiteData } from '#lib/types.ts';

export async function load({
	params,
	request,
	locals,
	route,
	url,
	setHeaders
}): Promise<WebsiteData & { atmo?: AtmoView; canonicalUrl?: string }> {
	const isEditRoute = route.id?.endsWith('/edit') || false;

	// Viewing goes through the page.atmo renderer (docs/phase-2.md). PUBLIC_LEGACY_VIEW=1 keeps
	// the previous renderer here, to compare the two.
	if (!isEditRoute && PUBLIC_LEGACY_VIEW !== '1') {
		// Sites live at /p/<handle>. The query string stays (the OG screenshot uses one).
		const atRoot = servesSiteAtRoot(request);
		// Where one site is served at `/`, a first segment with a dot is a page path, not a handle.
		if (params.actor && atRoot) {
			return loadSitePage({ request, locals, setHeaders, path: `/${params.actor}` });
		}
		if (params.actor) redirect(307, `/p/${params.actor}${url.search}`);
		// `/`: the site of this host. On the canonical host its pages are under /p/<handle>.
		return loadSitePage({
			request,
			locals,
			setHeaders,
			actor: atRoot ? undefined : PUBLIC_HANDLE || 'blento.app',
			path: '/'
		});
	}

	const platform = getPlatform();
	const cache = createCache(platform);

	const actor = await getActor({ request, paramActor: params.actor, platform });

	if (!actor) {
		throw error(404, 'Page not found');
	}

	const data = await loadData(actor, cache, platform);

	const isAnonymous = !locals.did;

	const site = siteHost(request);

	if (isEditRoute && locals.did !== data.did) {
		const customDomain = site;
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		// Custom domains and subdomains send people to the canonical site (an allowed origin).
		redirect(303, customDomain ? `${canonical}/login` : '/login', {
			external: [new URL(canonical).origin]
		});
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

	// Served on a custom domain: that domain is bound to this account (getActor resolved it).
	const canonicalUrl =
		site?.kind === 'custom'
			? `https://${site.host}/`
			: await canonicalSiteUrl({
					platform,
					did: data.did,
					handle: data.profile?.handle ?? data.handle,
					publicationUrl: data.publication?.url
				});

	return { ...data, canonicalUrl };
}
