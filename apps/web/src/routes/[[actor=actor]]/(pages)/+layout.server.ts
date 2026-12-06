import { siteHost } from '#lib/subdomains/host.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { loadData } from '#lib/website/data/load.ts';
import { PUBLIC_DOMAIN } from '$app/env/public';
import { error, redirect } from '@sveltejs/kit';
import { createCache } from '#lib/helpers/cache.ts';
import { getActor } from '#lib/helpers/actor.js';
import { logPageview } from '#lib/helpers/analytics.ts';
import { canonicalSiteUrl } from '#lib/subdomains/canonical.ts';

export async function load({ params, request, locals, route, setHeaders }) {
	const platform = getPlatform();
	const cache = createCache(platform);

	const actor = await getActor({ request, paramActor: params.actor, platform });

	if (!actor) {
		throw error(404, 'Page not found');
	}

	const data = await loadData(actor, cache, platform);

	const isEditRoute = route.id?.endsWith('/edit') || false;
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
