/**
 * Golden renders: the HTML and the serialized data of fixed sites, as hashes. A renderer change
 * that must not change published pages (planning/page-editor-v3.md §6.1, steps 4a/4b) keeps every
 * hash; one that does updates them on purpose (`-u`) and decides `RENDER_VERSION`.
 *
 * - The kit's four format fixtures, read from a fake PDS (no index), every page of each.
 * - The legacy fixture and a card set with every loader, converted on read.
 * - Every site of the card-usage snapshot (packages/legacy-migrate/scripts/snapshot.ts), converted on
 *   read, only with `pnpm test:replay`. The network answers only identity reads, so each
 *   card shows what it shows without its data.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { PUBLIC_DOMAIN } from '$app/env/public';
import { writeColor } from '@atmo-dev/kit/page-editor/core';
import type { Did } from '@atcute/lexicons';
import { migrate, type LegacyRecord } from '@blento/legacy-migrate';
import {
	handleOf,
	listRepos,
	readRepo,
	SNAPSHOT
} from '../../../../../packages/legacy-migrate/scripts/snapshot.ts';

const state = vi.hoisted(() => ({
	page: {
		data: {} as Record<string, unknown>,
		url: new URL('https://atmo.page/p/alice.example.com'),
		params: {}
	}
}));
vi.mock('$app/state', () => state);
// Remote functions a card calls during SSR when its data was not loaded with the page: they fail,
// as they do without their API, and the card shows its empty state.
vi.mock('$app/server', async (original) => ({
	...(await original<object>()),
	query: () =>
		Object.assign(() => Promise.reject(new Error('no remote functions in this test')), {
			__: { type: 'query' }
		})
}));

const { loadView, loadShareSource } = await import('./view.server.ts');
const { default: Site } = await import('./view/Site.svelte');
const { clearDidDocuments } = await import('#lib/atproto/did-documents.ts');

const PDS = 'https://pds.example.com';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const NOW = '2026-12-08T12:00:00.000Z';

type Value = Record<string, unknown>;
type Entry = { uri: string; value: Value };
type Bundle = { did: Did; handle: string; records: Entry[] };

/** The kit's fixture sites (`@atmo-dev/kit/page/fixtures`) and Blento's legacy one. */
const require = createRequire(import.meta.url);
const fixture = (path: string) =>
	JSON.parse(
		readFileSync(
			path.endsWith('legacy.json')
				? new URL(`../../../../../packages/legacy-migrate/fixtures/${path}`, import.meta.url)
				: require.resolve(`@atmo-dev/kit/page/fixtures/${path}`),
			'utf8'
		)
	);

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** A PDS with `records`, the PLC directory and the AppView's profile reads; 404 for the rest. */
function network(records: Entry[], handles: Record<string, string>) {
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			const p = url.searchParams;
			if (url.hostname === 'plc.directory') {
				const id = decodeURIComponent(url.pathname.slice(1));
				return json({
					id,
					alsoKnownAs: handles[id] ? [`at://${handles[id]}`] : [],
					service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: PDS }]
				});
			}
			const method = url.pathname.split('/').pop();
			if (method === 'com.atproto.repo.getRecord') {
				const key = `at://${p.get('repo')}/${p.get('collection')}/${p.get('rkey')}`;
				const found = records.find((record) => record.uri === key);
				return found
					? json({ uri: key, cid: CID, value: found.value })
					: json({ error: 'RecordNotFound', message: 'Could not locate record' }, 400);
			}
			if (method === 'com.atproto.repo.listRecords') {
				const prefix = `at://${p.get('repo')}/${p.get('collection')}/`;
				return json({
					records: records
						.filter((record) => record.uri.startsWith(prefix))
						.map((record) => ({ uri: record.uri, cid: CID, value: record.value }))
				});
			}
			if (method === 'app.bsky.actor.getProfile') {
				const actor = p.get('actor')!;
				const profile = records.find((r) => r.uri === `at://${actor}/app.bsky.actor.profile/self`);
				return json({
					did: actor,
					handle: handles[actor] ?? 'handle.invalid',
					displayName: profile?.value.displayName,
					description: profile?.value.description
				});
			}
			return json({ error: 'NotFound', message: 'not here' }, 404);
		})
	);
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

async function draw(options: Parameters<typeof loadView>[0]) {
	clearDidDocuments();
	const { view, data } = await loadView(options);
	const page = await render(Site, { props: { view, data } });
	return {
		html: page.head + page.body,
		data: JSON.stringify({ ...data, atmo: view })
	};
}

const both = async (options: Parameters<typeof loadView>[0]) => {
	const { html, data } = await draw(options);
	expect(html).not.toMatch(/data-card-example|data-owner-setup|data-feed-example/);
	if (process.env.GOLDEN_DUMP) {
		const { mkdirSync, writeFileSync } = await import('node:fs');
		mkdirSync(process.env.GOLDEN_DUMP, { recursive: true });
		writeFileSync(
			`${process.env.GOLDEN_DUMP}/${hash(options.did + options.path + !!options.loaded)}.html`,
			html
		);
	}
	return `${hash(html)} ${hash(data)}`;
};

/** The legacy records of a repository, converted as a site without `page.atmo.site/self` is. */
const converted = (repo: Parameters<typeof migrate>[0]) => {
	const result = migrate(repo);
	if (!result) return undefined;
	return {
		site: result.site.value as unknown as Value,
		pages: result.pages.map((page) => ({ uri: page.uri, value: page.value as unknown as Value })),
		migrated: false,
		todo: result.todo,
		known: [...(repo.pages ?? []), ...(repo.publications ?? [])] as never
	};
};

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(NOW));
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

it('uses only a bound address for public metadata, profile links and share cards', async () => {
	const { did, handle, records }: Bundle = fixture('multipage/bundle.json');
	const site = records.find((r) => r.uri.endsWith('/page.atmo.site/self'))!;
	const candidate = 'https://pending.example.org';
	site.value.canonicalUrl = candidate;
	network(records, { [did]: handle });
	for (const bound of [false, true]) {
		const get = async (host: string) =>
			bound && host === 'pending.example.org' ? did : 'did:example:other';
		const platform = { env: { CUSTOM_DOMAINS: { get } } } as unknown as App.Platform;
		const options = { did, platform, path: '/about', base: `/p/${handle}` };
		const { view, data } = await loadView(options);
		const { head } = await render(Site, { props: { view, data } });
		const home = bound ? candidate : `${PUBLIC_DOMAIN || 'https://atmo.page'}/p/${handle}`;
		expect(head).toContain(`rel="canonical" href="${home}/about"`);
		expect(head).toContain(`property="og:url" content="${home}/about"`);
		expect(data.publication?.url).toBe(bound ? candidate : undefined);
		expect((await loadShareSource(options))?.domain).toBe(
			bound ? 'pending.example.org' : undefined
		);
	}
});

describe('golden renders', () => {
	it('the format fixtures, every page', async () => {
		const out: Record<string, string> = {};
		for (const name of ['bento', 'linktree', 'sections', 'multipage']) {
			const bundle: Bundle = fixture(`${name}/bundle.json`);
			network(bundle.records, { [bundle.did]: bundle.handle });
			const paths = bundle.records
				.filter((record) => record.uri.includes('/page.atmo.page/'))
				.map((record) => String(record.value.path ?? '/'))
				.map((path) => {
					// An item page: its first document.
					const doc = bundle.records.find((r) => r.uri.includes('/site.standard.document/'));
					return path.replace(/:[a-z]+/, doc?.uri.split('/').pop() ?? 'x');
				});
			for (const path of paths) {
				out[`${name} ${path}`] = await both({
					did: bundle.did,
					path,
					base: `/p/${bundle.handle}`
				});
			}
		}
		await expect(`${JSON.stringify(out, null, '\t')}\n`).toMatchFileSnapshot(
			'__golden__/fixtures.json'
		);
	});

	it('converted on read: the legacy fixture', async () => {
		const legacy = fixture('bento/legacy.json');
		const records = ['cards', 'sections', 'nodes', 'pages', 'publications'].flatMap(
			(name) => legacy[name] ?? []
		);
		network(records, { [legacy.did]: 'legacy.example.com' });
		const out = {
			pds: await both({ did: legacy.did, path: '/', base: '/p/legacy.example.com' }),
			loaded: await both({
				did: legacy.did,
				path: '/',
				base: '/p/legacy.example.com',
				loaded: converted(legacy)
			})
		};
		await expect(`${JSON.stringify(out, null, '\t')}\n`).toMatchFileSnapshot(
			'__golden__/legacy.json'
		);
	});

	it('renders creative flows from public records, with a content-free invitation only after opt-in', async () => {
		const bundle: Bundle = fixture('sections/bundle.json');
		const page = bundle.records.find(
			(record) => record.uri.includes('/page.atmo.page/') && record.value.path === '/'
		)!;
		const flow = (preset: string, copy: string[], style: Value = {}) => ({
			id: preset,
			kind: 'container',
			preset,
			layout: { $type: 'page.atmo.layout#flow' },
			style,
			children: copy.map((text, index) => ({
				id: `${preset}-${index}`,
				kind: 'leaf',
				content: { $type: 'page.atmo.content#text', format: 'plain', text }
			}))
		});
		page.value.sections = [
			flow('hero', ['A borrowed sky', 'A print journal'], {
				section: { name: 'Outline only', width: 'full', space: 'flush' },
				block: { tone: 'clear' }
			}),
			flow('accordion', ['How many copies?', 'An edition of twenty.']),
			flow('quote', ['An untold story', 'K.'], { block: { font: 'serif' } }),
			flow('divider', [], { block: { pattern: 'dots' } }),
			flow('timeline', ['March', 'Under the stars', 'A night walk.']),
			flow('split', ['Not for display'], { section: { hidden: true } })
		];
		const args = { did: bundle.did, path: '/', base: `/p/${bundle.handle}` };
		network(bundle.records, { [bundle.did]: bundle.handle });
		// A site-wide preference cannot opt in one of its pages.
		const site = bundle.records.find((r) => r.uri.includes('/page.atmo.site/'))!;
		site.value.theme = { ...(site.value.theme as Value), shareLayout: true };
		const original = await draw(args);
		expect(original.html).toContain('data-story="hero"');
		expect(original.html).toContain('data-width="full"');
		for (const phrase of [
			'A borrowed sky',
			'An edition of twenty.',
			'An untold story',
			'Under the stars'
		])
			expect(original.html).toContain(phrase);
		for (const word of [
			'Add photo',
			'Add question',
			'data-section-handle',
			'data-settings-button',
			'Not for display',
			'Outline only',
			'Build a page like this',
			'Edit website',
			'Share website'
		])
			expect(original.html).not.toContain(word);
		expect(JSON.parse(original.data).atmo.layoutCode).toBeUndefined();
		page.value.theme = { shareLayout: true };
		const enabled = await draw(args);
		const code = JSON.parse(enabled.data).atmo.layoutCode;
		expect(code).toBeTruthy();
		const decoded = Buffer.from(code, 'base64url').toString();
		expect(JSON.parse(decoded).parts.map((p: Value) => p.kind)).toEqual([
			'hero',
			'accordion',
			'quote',
			'divider',
			'timeline'
		]);
		for (const word of ['A borrowed sky', 'Not for display', 'Outline only', bundle.did])
			expect(decoded).not.toContain(word);
		const { trialEnabled } = await import('#lib/page-editor/trial-enabled.ts');
		expect(enabled.html.includes('Build a page like this')).toBe(trialEnabled);
		expect(enabled.html.includes('made with')).toBe(!trialEnabled);
		page.value.theme = { shareLayout: 'true' };
		const invalid = await draw(args);
		expect(invalid.html).not.toContain('Build a page like this');
		expect(JSON.parse(invalid.data).atmo.layoutCode).toBeUndefined();
	});

	it.each([false, true])(
		'assigns Canvas gestures by visible sections, not empty grids (mixed: %s)',
		async (mixed) => {
			const bundle: Bundle = fixture('sections/bundle.json');
			const page = bundle.records.find((record) => record.uri.includes('/page.atmo.page/'))!;
			const sections = page.value.sections as { id: string; children: Value[] }[];
			const grid = sections.find((s) => s.id === 'work')!;
			page.value.sections = [
				{ ...grid, preset: 'canvas', style: { canvas: { version: 1, objects: [] } } },
				{ ...grid, id: 'other', label: mixed ? 'Another section' : '', children: [] }
			];
			network(bundle.records, { [bundle.did]: bundle.handle });
			const { html, data } = await draw({
				did: bundle.did,
				path: '/',
				base: `/p/${bundle.handle}`
			});
			expect(html).toContain('data-canvas');
			expect(html.includes('view alone')).toBe(!mixed);
			expect(JSON.parse(data).atmo.sections).toHaveLength(mixed ? 2 : 1);
		}
	);

	it('renders page stickers outside the content flow without controls or extra layout slots', async () => {
		const bundle: Bundle = fixture('sections/bundle.json');
		const page = bundle.records.find((record) => record.uri.includes('/page.atmo.page/'))!;
		const sections = page.value.sections as { id: string; children: Value[] }[];
		const photo = sections.find((s) => s.id === 'work')!.children.find((n) => n.id === 'work-4')!;
		page.value.sections = [
			...sections,
			{
				...photo,
				id: 'decoration',
				preset: 'page-sticker',
				style: { sticker: { wide: { x: 265, y: 200, size: 130, angle: -35 } } }
			}
		];
		network(bundle.records, { [bundle.did]: bundle.handle });
		const { html, data } = await draw({ did: bundle.did, path: '/', base: `/p/${bundle.handle}` });
		expect(html).toContain('data-artwork="decoration"');
		expect(html).toContain('--angle: -35');
		// Kit's Sticker: a plain image until the browser coats it.
		expect(html).toMatch(
			/data-artwork="decoration"[^>]*>\s*(<!--[^>]*-->)*\s*<span data-slot="sticker"/
		);
		expect(html).not.toContain('Move sticker');
		const { atmo } = JSON.parse(data);
		expect(atmo.stickers).toHaveLength(1);
		expect(atmo.sections.some((s: Value) => s.id === 'decoration')).toBe(false);
	});

	it('renders WebTiles as store links before hydration in both Grid and List', async () => {
		const bundle: Bundle = fixture('sections/bundle.json');
		const page = bundle.records.find((record) => record.uri.includes('/page.atmo.page/'))!;
		const sections = page.value.sections as { id: string; children: Value[] }[];
		const cell = sections.find((s) => s.id === 'work')!.children.find((n) => n.id === 'work-4')!;
		const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
		const content = { $type: 'page.atmo.content#tile', uri: `at://${did}/ing.dasl.masl/sun` };
		cell.content = content;
		cell.fallback = { title: 'Sky dial', uri: 'https://example.org/ignored' };
		sections
			.find((s) => s.id === 'contact')!
			.children.push({ id: 'sundial', kind: 'leaf', content });
		network(bundle.records, { [bundle.did]: bundle.handle });
		const { html } = await draw({ did: bundle.did, path: '/', base: `/p/${bundle.handle}` });
		expect(html.match(/data-webtile="idle"/g)).toHaveLength(2);
		expect(html).toContain(`href="https://apps.atmo.tools/app/${did}/sun"`);
		expect(html).toContain('Sky dial');
		expect(html).not.toContain('Runs in Preview');
		expect(html).not.toContain('load.webtil.es');
	});

	it('renders a background only inside its target section with no independent card or controls', async () => {
		const bundle: Bundle = fixture('sections/bundle.json');
		const page = bundle.records.find((record) => record.uri.includes('/page.atmo.page/'))!;
		const sections = page.value.sections as { id: string; children: Value[] }[];
		const photo = sections.find((s) => s.id === 'work')!.children.find((n) => n.id === 'work-4')!;
		const paper = (target: string) => ({
			...photo,
			id: `background-${target}`,
			preset: 'section-photo',
			style: {
				sectionPhoto: { target, shade: 46, ink: 'dark' },
				imageFrame: { ratio: 'original', x: 200, y: 500, zoom: 175 }
			}
		});
		page.value.sections = [...sections, paper('work'), paper('absent')];
		network(bundle.records, { [bundle.did]: bundle.handle });
		const { html, data } = await draw({ did: bundle.did, path: '/', base: `/p/${bundle.handle}` });
		expect(html.match(/data-section-photo/g)).toHaveLength(1);
		expect(html).toContain('--shade: 0.46');
		expect(html).toContain('--crop-x: 20%; --crop-y: 50%; --crop-scale: 1.75');
		expect(html).not.toContain('Crop image');
		const { atmo } = JSON.parse(data);
		expect(atmo.sectionPhotos).toHaveLength(1);
		expect(atmo.sections.some((s: { id: string }) => s.id.startsWith('background-'))).toBe(false);
	});

	it('renders the profile crop on the avatar only, without editor controls', async () => {
		const bundle: Bundle = fixture('sections/bundle.json');
		const page = bundle.records.find((record) => record.uri.includes('/page.atmo.page/'))!;
		const profile = (page.value.sections as Value[]).find((node) => node.id === 'profile')!;
		profile.style = { imageFrame: { ratio: 'original', x: 200, y: 500, zoom: 175 } };
		network(bundle.records, { [bundle.did]: bundle.handle });
		const { html } = await draw({ did: bundle.did, path: '/', base: `/p/${bundle.handle}` });
		expect(html).toMatch(
			/<div(?=[^>]*profile-avatar)[^>]*--crop-x: 20%; --crop-y: 50%; --crop-scale: 1.75/
		);
		expect(html).not.toContain('Crop image');
	});

	it('renders stored Grid and List crops without changing the source image', async () => {
		const bundle: Bundle = fixture('sections/bundle.json');
		const page = bundle.records.find((record) => record.uri.includes('/page.atmo.page/'))!;
		const sections = page.value.sections as { id: string; children: Value[] }[];
		const photo = sections.find((s) => s.id === 'work')!.children.find((n) => n.id === 'work-4')!;
		const rows = sections.find((s) => s.id === 'contact')!.children;
		const imageFrame = { ratio: 'banner', x: 143, y: 920, zoom: 225 };
		photo.style = { imageFrame };
		rows.push({ ...photo, id: 'framed' }, { ...photo, id: 'original', style: {} });
		network(bundle.records, { [bundle.did]: bundle.handle });
		const { html } = await draw({ did: bundle.did, path: '/', base: `/p/${bundle.handle}` });
		expect(html.match(/--crop-x: 14.3%; --crop-y: 92%; --crop-scale: 2.25/g)).toHaveLength(2);
		expect(html).toContain('aspect-ratio: 3;');
		expect(html).toContain('natural-image-row');
	});

	it('renders a stored List with individual button, link and contact surfaces', async () => {
		const bundle: Bundle = fixture('linktree/bundle.json');
		const page = bundle.records.find((record) => record.uri.includes('/page.atmo.page/'))!;
		const rows = (page.value.sections as { id: string; children: Value[] }[]).find(
			(section) => section.id === 'links'
		)!.children;
		const row = (id: string) => rows.find((item) => item.id === id)!;
		writeColor(row('shop'), 'accent');
		writeColor(row('press'), 'blue');
		writeColor(row('contact'), 'transparent');
		network(bundle.records, { [bundle.did]: bundle.handle });
		const { html } = await draw({ did: bundle.did, path: '/', base: `/p/${bundle.handle}` });
		// Ignore Svelte hydration markers between each surface and its anchor.
		const markup = html.replace(/<!--.*?-->/gs, '');
		expect(markup).toMatch(/data-card-surface="accent"[^>]*>\s*<a id="shop"/);
		expect(markup).toMatch(/data-card-surface="accent"[^>]*\bblue\b[^>]*>\s*<a id="press"/);
		expect(markup).toMatch(/data-card-surface="transparent"[^>]*>\s*<a id="contact"/);
	});

	it('a page over the budget renders only its fallback', async () => {
		const bundle: Bundle = fixture('linktree/bundle.json');
		const records = bundle.records.map((record) =>
			record.uri.includes('/page.atmo.page/')
				? {
						...record,
						value: {
							...record.value,
							sections: Array.from({ length: 1001 }, (_, i) => ({ id: `n${i}`, kind: 'leaf' }))
						}
					}
				: record
		);
		network(records, { [bundle.did]: bundle.handle });
		const { html } = await draw({ did: bundle.did, path: '/', base: `/p/${bundle.handle}` });
		expect(html).toContain('This page is too large to show');
	});

	it('a malformed page renders nothing or its fallback, and never hides the site', async () => {
		const bundle: Bundle = fixture('multipage/bundle.json');
		const pages = bundle.records.filter((record) => record.uri.includes('/page.atmo.page/'));
		const home = String(
			bundle.records.find((record) => record.uri.endsWith('/page.atmo.site/self'))!.value.home
		);
		const sibling = pages.find((record) => record.uri !== home)!;
		for (const sections of ['x', { a: 1 }, [null]]) {
			const broken = (uri: string) =>
				bundle.records.map((record) =>
					record.uri === uri ? { ...record, value: { ...record.value, sections } } : record
				);
			network(broken(sibling.uri), { [bundle.did]: bundle.handle });
			const { html } = await draw({ did: bundle.did, path: '/', base: `/p/${bundle.handle}` });
			expect(html).toContain('data-atmo-site');
			network(broken(home), { [bundle.did]: bundle.handle });
			const own = await draw({ did: bundle.did, path: '/', base: `/p/${bundle.handle}` });
			expect(own.html).toContain('data-atmo-site');
		}
	});

	const sites = import.meta.env.MODE === 'replay' ? listRepos() : [];
	it.skipIf(!sites.length)(
		'every site of the card-usage snapshot, converted on read',
		{ timeout: 600_000 },
		async () => {
			const out: Record<string, string> = {};
			for (const did of sites) {
				const repo = readRepo(did);
				const loaded = converted(repo);
				if (!loaded) continue;
				const handle = handleOf(did) ?? did;
				const profile = JSON.parse(
					existsSync(`${SNAPSHOT}/repos/${did}/app.bsky.actor.profile.json`)
						? readFileSync(`${SNAPSHOT}/repos/${did}/app.bsky.actor.profile.json`, 'utf8')
						: '{"records":[]}'
				).records as LegacyRecord[];
				network(profile as Entry[], { [did]: handle });
				try {
					out[did] = await both({ did: did as Did, path: '/', base: `/p/${handle}`, loaded });
				} catch (cause) {
					throw new Error(`${did}: ${String((cause as Error)?.message ?? cause)}`, { cause });
				}
			}
			await expect(`${JSON.stringify(out, null, '\t')}\n`).toMatchFileSnapshot(
				'__golden__/snapshot-sites.json'
			);
		}
	);
});
