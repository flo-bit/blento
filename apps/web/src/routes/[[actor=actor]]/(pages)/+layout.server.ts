import { siteHost } from '#lib/subdomains/host.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { loadData } from '#lib/website/data/load.ts';
import {
	PUBLIC_ATMO_WRITE,
	PUBLIC_ATMO_WRITE_DIDS,
	PUBLIC_DOMAIN,
	PUBLIC_EDITOR,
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
import type { AtmoView } from '#lib/page/types.ts';
import { canWriteAtmo, editorFor } from '#lib/atmo/flags.ts';
import { hasStoredSite, loadEditor, type PageView } from '#lib/atmo/editor/load.server.ts';
import type { EditorDoc } from '#lib/atmo/editor/tree.ts';
import { editorTheme } from '#lib/atmo/theme.ts';
import {
	loadDocument,
	loadPageViews,
	type PageView as V3PageView
} from '#lib/page-editor/load.server.ts';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';

const flags = { PUBLIC_EDITOR, PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS };
import type { WebsiteData } from '#lib/types.ts';

export async function load({ params, request, locals, route, url, setHeaders }): Promise<
	WebsiteData & {
		atmo?: AtmoView;
		pageViews?: Record<string, PageView>;
		editor?: EditorDoc;
		editorPds?: string;
		atmoWrite?: boolean;
		canonicalUrl?: string;
		/** The legacy editor on a site that renders from `page.atmo.site/self`. */
		storedAtmoSite?: boolean;
		/** `/` on atmo.page: the product homepage, with no site data. */
		homepage?: true;
		/** The editor only: who is signed in (views ask `/api/session`). */
		authDid?: string | null;
		/** The v3 editor (`PUBLIC_EDITOR=v3`): the document and how the site draws its pages. */
		v3?: {
			doc: PageDocument;
			views: Record<string, V3PageView>;
			pds?: string;
			write: boolean;
			base: string;
		};
	}
> {
	const isEditRoute = route.id?.endsWith('/edit') || false;

	// `/` on atmo.page itself: the product homepage. Loads nothing.
	if (showsHomepage({ PUBLIC_HOMEPAGE, isEditRoute, actor: params.actor, request })) {
		setHeaders({ 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600' });
		return { homepage: true } as WebsiteData & { homepage: true };
	}

	// Viewing goes through the page.atmo renderer (docs/phase-2.md).
	if (!isEditRoute) {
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

	// `/<handle>/edit` and `/edit`: the editor, for the owner only.
	const platform = getPlatform();
	const cache = createCache(platform);

	const actor = await getActor({ request, paramActor: params.actor, platform });

	if (!actor) {
		throw error(404, 'Page not found');
	}

	const site = siteHost(request);

	const editor = editorFor(flags, actor, url.searchParams.get('editor'));

	// The v3 editor (spec §6.3 step 1), for the owner on the allowlist. A legacy site it cannot
	// convert (an unmapped card, a placeholder tile) keeps the legacy editor.
	if (locals.did === actor && editor === 'v3') {
		const base = params.actor ? `/p/${params.actor}` : '';
		const loaded = await loadDocument(actor).catch((cause) => {
			console.warn('v3 loadDocument:', cause);
			error(502, 'Your page could not be loaded. Reload to try again.');
		});
		if (loaded.kind === 'document') {
			setHeaders({ 'Cache-Control': 'private, no-store' });
			const { views, pds } = await loadPageViews(loaded.doc, { base, cache, platform });
			const home = views[loaded.doc.pages[0].rkey];
			const data = home?.data ?? (await loadData(actor, cache, platform));
			locals.themeCss = editorTheme(
				loaded.doc.site.value.theme,
				loaded.doc.pages[0]?.value.theme
			).css;
			return {
				...data,
				authDid: locals.did,
				v3: { doc: loaded.doc, views, pds, write: canWriteAtmo(flags, actor), base },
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
	}

	// The page.atmo editor (docs/phase-2.md, "Flags"), for the owner only. A site it cannot edit
	// yet (see loadDoc) keeps the legacy editor.
	if (locals.did === actor && editor === 'atmo') {
		const loaded = await loadEditor({
			did: actor,
			base: params.actor ? `/p/${params.actor}` : '',
			cache,
			platform
		});
		if (loaded) {
			setHeaders({ 'Cache-Control': 'private, no-store' });
			// The page in the site's theme from the first paint (hooks.server.ts adds the <style>).
			locals.themeCss = editorTheme(
				loaded.editor.site.value.theme,
				loaded.editor.pages[0]?.value.theme
			).css;
			return {
				...loaded.data,
				authDid: locals.did,
				atmo: loaded.atmo,
				pageViews: loaded.pageViews,
				editor: loaded.editor,
				editorPds: loaded.pds,
				// Whether Save writes page.atmo records; without it this editor does not save.
				atmoWrite: canWriteAtmo(flags, actor),
				canonicalUrl:
					site?.kind === 'custom'
						? `https://${site.host}/`
						: await canonicalSiteUrl({
								platform,
								did: actor,
								handle: loaded.data.handle,
								publicationUrl: loaded.data.publication?.url
							})
			};
		}
	}

	const data = await loadData(actor, cache, platform);

	if (locals.did !== data.did) {
		const customDomain = site;
		const canonical = PUBLIC_DOMAIN || 'https://blento.app';
		// Custom domains and subdomains send people to the canonical site (an allowed origin).
		redirect(303, customDomain ? `${canonical}/login` : '/login', {
			external: [new URL(canonical).origin]
		});
	}

	setHeaders({ 'Cache-Control': 'private, no-store' });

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

	// The legacy editor on a site already stored as page.atmo: its saves would not show.
	const storedAtmoSite = (await hasStoredSite(data.did)) === true;

	return {
		...data,
		canonicalUrl,
		...(storedAtmoSite ? { storedAtmoSite } : {}),
		authDid: locals.did
	};
}
