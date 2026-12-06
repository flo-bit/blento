/**
 * A static reader for `page.atmo` sites. No framework, no backend.
 *
 *   ?fixture=bento|linktree|sections|multipage   a bundle from ../fixtures
 *   ?handle=alice.example.com                    a live account, read from its PDS
 *   ?handle=…&legacy=1                           a Blento site that has not been migrated yet,
 *                                                converted on read with the migration mapping
 *
 * The page path is the URL hash (`#/blog/3k…`). Showing a page takes two record reads:
 * `page.atmo.site/self`, then the page (or, for a site with several pages, one listing of them).
 */
import { fixtureRepo, parseAtUri, pdsRepo, type Entry, type Repo } from './data.ts';
import { h } from './dom.ts';
import { legacyRepo } from './legacy.ts';
import { applyTheme, renderNavigation, renderPage, type Context } from './render.ts';

const query = new URLSearchParams(location.search);
const app = document.getElementById('app')!;

/** Static paths win over parameterised ones; on a tie the lowest record key wins. */
function route(pages: Entry[], home: string, path: string) {
	const rkey = (entry: Entry) => parseAtUri(entry.uri).rkey;
	const sorted = [...pages].sort((a, b) => (rkey(a) < rkey(b) ? -1 : 1));
	if (path === '/') return { page: sorted.find((entry) => entry.uri === home), params: {} };
	const exact = sorted.find((entry) => entry.uri !== home && entry.value.path === path);
	if (exact) return { page: exact, params: {} };
	const segments = path.split('/');
	for (const entry of sorted) {
		const pattern = String(entry.value.path ?? '').split('/');
		if (pattern.length !== segments.length || !pattern.some((part) => part.startsWith(':')))
			continue;
		const params: Record<string, string> = {};
		const matches = pattern.every((part, index) => {
			if (part.startsWith(':')) return (params[part.slice(1)] = segments[index]) !== '';
			return part === segments[index];
		});
		if (matches) return { page: entry, params };
	}
	return { page: undefined, params: {} };
}

function memo<T>(load: () => Promise<T>): () => Promise<T> {
	let value: Promise<T> | undefined;
	return () => (value ??= load());
}

async function show(repo: Repo): Promise<void> {
	const path = decodeURIComponent(location.hash.slice(1)) || '/';
	const siteUri = query.get('site') ?? `at://${repo.did}/page.atmo.site/self`;
	repo.reads = 0;

	// Read 1: the site.
	const site = await repo.getRecord(siteUri);
	if (!site) throw new Error(`${repo.handle ?? repo.did} has no page.atmo site.`);

	// Read 2: the page. A single page is fetched directly; anything else needs the page list.
	const listPages = memo(async () =>
		(await repo.listRecords(repo.did, 'page.atmo.page')).filter(
			(entry) => entry.value.site === siteUri
		)
	);
	const direct = path === '/' && !site.navigation?.length;
	const pages = direct
		? [{ uri: site.home, value: await repo.getRecord(site.home) }]
		: await listPages();
	const { page, params } = route(
		pages.filter((entry) => entry.value),
		site.home,
		path
	);
	const reads = repo.reads;

	const ctx: Context = {
		repo,
		site,
		siteUri,
		page: page ?? { uri: '', value: { sections: [] } },
		params,
		pages: direct ? listPages : async () => pages,
		identity: memo(async () => {
			// Identity is the site's; empty fields fall back to the Bluesky profile, read live.
			const complete = site.name && site.description !== undefined && site.icon;
			const profile = complete
				? undefined
				: await repo.getRecord(`at://${repo.did}/app.bsky.actor.profile/self`);
			const icon = site.icon?.image?.ref?.$link ?? profile?.avatar?.ref?.$link;
			return {
				name: site.name || profile?.displayName || repo.handle || repo.did,
				description: site.description ?? profile?.description ?? '',
				icon: icon ? repo.blobUrl(repo.did, icon) : undefined
			};
		})
	};

	applyTheme(document.documentElement, site, ctx.page.value);
	const body = page
		? await renderPage(ctx)
		: h('main', {}, h('p', { class: 'muted' }, `No page at ${path}.`));
	app.replaceChildren(...[await renderNavigation(ctx), body].filter((part) => part !== null));

	const { name } = await ctx.identity();
	document.title = [ctx.page.value.title, name].filter(Boolean).join(' · ');
	document.querySelector('link[rel=canonical]')?.remove();
	const canonical =
		ctx.canonical ??
		(site.canonicalUrl ? site.canonicalUrl + (path === '/' ? '' : path) : undefined);
	if (canonical) document.head.append(h('link', { rel: 'canonical', href: canonical }));
	document.documentElement.dataset.reads = String(reads);
	document.documentElement.dataset.ready = 'true';
	console.info(`page.atmo reader: ${reads} record reads to route ${path}, ${repo.reads} in total`);
}

async function start(): Promise<void> {
	const fixture = query.get('fixture');
	const handle = query.get('handle');
	if (!fixture && !handle) {
		const names = ['bento', 'linktree', 'sections', 'multipage'];
		app.replaceChildren(
			h(
				'main',
				{ class: 'index' },
				h('h1', {}, 'page.atmo reader'),
				...names.map((name) => h('a', { class: 'button', href: `?fixture=${name}` }, name)),
				h(
					'form',
					{},
					h('input', { name: 'handle', placeholder: 'handle', 'aria-label': 'Handle' }),
					h('button', { class: 'button' }, 'Read from PDS')
				)
			)
		);
		return;
	}
	let repo = fixture
		? await fixtureRepo(fixture)
		: await pdsRepo(handle!, {
				resolver: query.get('resolver') ?? 'https://public.api.bsky.app',
				plc: query.get('plc') ?? 'https://plc.directory'
			});
	if (query.has('legacy')) repo = await legacyRepo(repo);
	const render = () =>
		show(repo).catch((error) => {
			app.replaceChildren(
				h('main', {}, h('p', { class: 'muted' }, String(error.message ?? error)))
			);
			document.documentElement.dataset.ready = 'error';
		});
	addEventListener('hashchange', () => {
		scrollTo(0, 0);
		void render();
	});
	await render();
}

void start();
