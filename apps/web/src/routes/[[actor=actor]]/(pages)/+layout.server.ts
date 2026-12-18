import { siteHost } from '#lib/subdomains/host.ts';
import { getPlatform } from '#lib/server/platform.ts';
import {
	PUBLIC_ATMO_WRITE,
	PUBLIC_ATMO_WRITE_DIDS,
	PUBLIC_DOMAIN,
	PUBLIC_HANDLE,
	PUBLIC_HOMEPAGE
} from '$app/env/public';
import { error, redirect } from '@sveltejs/kit';
import { createCache } from '#lib/helpers/cache.ts';
import { getActor } from '#lib/helpers/actor.js';
import { canonicalSiteUrl } from '#lib/subdomains/canonical.ts';
import { loadSitePage } from '#lib/atmo/page.server.ts';
import { servesSiteAtRoot } from '#lib/atmo/host.ts';
import { showsHomepage } from '#lib/home/route.ts';
import { homeTheme } from '#lib/home/iterations/home-state.ts';
import type { AtmoView } from '#lib/page/types.ts';
import { canWriteAtmo } from '#lib/atmo/flags.ts';
import { editorTheme } from '#lib/atmo/theme.ts';
import { loadDocument, loadPageViews, type PageView } from '#lib/page-editor/load.server.ts';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import type { WebsiteData } from '#lib/types.ts';

export async function load({ params, request, locals, route, url, setHeaders }): Promise<
	WebsiteData & {
		atmo?: AtmoView;
		canonicalUrl?: string;
		homepage?: true;
		authDid?: string | null;
		v3?: {
			doc: PageDocument;
			views: Record<string, PageView>;
			pds?: string;
			write: boolean;
			base: string;
			offerBlento?: boolean;
		};
	}
> {
	const isEditRoute = route.id?.endsWith('/edit') || false;
	if (showsHomepage({ PUBLIC_HOMEPAGE, isEditRoute, actor: params.actor, request })) {
		setHeaders({ 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600' });
		locals.themeCss = homeTheme(url.searchParams).css;
		return { homepage: true } as WebsiteData & { homepage: true };
	}

	if (!isEditRoute) {
		// Sites live at /p/<handle>. The query string stays (the OG screenshot uses one).
		const atRoot = servesSiteAtRoot(request);
		if (params.actor && atRoot) {
			return loadSitePage({ request, locals, setHeaders, path: `/${params.actor}` });
		}
		if (params.actor) redirect(307, `/p/${params.actor}${url.search}`);
		return loadSitePage({
			request,
			locals,
			setHeaders,
			actor: atRoot ? undefined : PUBLIC_HANDLE || 'blento.app',
			path: '/'
		});
	}

	setHeaders({ 'Cache-Control': 'private, no-store' });
	const platform = getPlatform();
	const actor = await getActor({ request, paramActor: params.actor, platform });
	if (!actor) error(404, 'Page not found');
	const site = siteHost(request);
	if (locals.did !== actor) {
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		redirect(303, site ? `${canonical}/login` : '/login', {
			external: [new URL(canonical).origin]
		});
	}

	const base = params.actor ? `/p/${params.actor}` : '';
	const { doc, offerBlento } = await loadDocument(actor).catch((cause) => {
		console.warn('loadDocument:', cause);
		error(502, 'Your page could not be loaded. Reload to try again.');
	});
	const { views, pds } = await loadPageViews(doc, { base, cache: createCache(platform), platform });
	const data = views[doc.pages[0].rkey]?.data;
	if (!data) error(502, 'Your page could not be loaded. Reload to try again.');
	locals.themeCss = editorTheme(doc.site.value.theme, doc.pages[0].value.theme).css;
	return {
		...data,
		authDid: locals.did,
		v3: {
			doc,
			offerBlento,
			views,
			pds,
			write: canWriteAtmo({ PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS }, actor),
			base
		},
		canonicalUrl:
			site?.kind === 'custom'
				? `https://${site.host}/`
				: await canonicalSiteUrl({
						platform,
						did: actor,
						handle: data.handle,
						publicationUrl: data.publication?.url
					})
	};
}
