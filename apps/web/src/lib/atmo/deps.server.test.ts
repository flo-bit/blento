/**
 * The dependencies of a render (planning/page-cache.md §2): the four format fixtures, read from
 * the index as atmo.page reads them, and a legacy site converted on read, give the expected sets;
 * the editor (records handed in) records nothing.
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createIngestEvent, ingestRecords } from '@atmo-dev/contrail';
import { createSqliteDatabase } from '@atmo-dev/contrail/sqlite';
import type { D1Database } from '@cloudflare/workers-types';
import type { Did } from '@atcute/lexicons';
import { readFileSync } from 'node:fs';
import type { RecordedDep } from '@blento/sources';

/** The kit's fixture sites (`@atmo-dev/kit/page/fixtures`). */
const FIXTURES = new URL(
	'../',
	pathToFileURL(
		createRequire(import.meta.url).resolve('@atmo-dev/kit/page/fixtures/bento/bundle.json')
	)
);

const { contrail } = await import('#lib/contrail/index.ts');
const { loadView } = await import('./view.server.ts');
const { oldLoaderDeps, depRecorder } = await import('./deps.server.ts');
const { clearDidDocuments } = await import('#lib/atproto/did-documents.ts');

const PDS = 'https://pds.example.com';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const NOW = Date.parse('2026-12-08T12:00:00Z');

type Value = Record<string, unknown>;
type Bundle = { did: Did; handle: string; records: { uri: string; value: Value }[] };

const bundle = (name: string): Bundle =>
	JSON.parse(readFileSync(new URL(`${name}/bundle.json`, FIXTURES), 'utf8'));

/** An index loaded from an Alluvium export that carried `page.atmo.*`, holding `records`. */
async function index(bundles: Bundle[], extra: { uri: string; value: Value }[] = []) {
	const db = createSqliteDatabase(':memory:');
	await contrail.init(db);
	await db
		.prepare("INSERT INTO _contrail_meta (key, value) VALUES ('alluvium_bootstrap', ?)")
		.bind(
			JSON.stringify({
				v: 1,
				phase: 'complete',
				collections: ['app.blento.card', 'page.atmo.page', 'page.atmo.site']
			})
		)
		.run();
	for (const { did, handle } of bundles) {
		for (const name of ['card', 'section', 'node', 'page']) {
			await db
				.prepare('INSERT INTO backfills (did, collection, completed) VALUES (?, ?, 1)')
				.bind(did, `app.blento.${name}`)
				.run();
		}
		await db
			.prepare('INSERT INTO identities (did, handle, pds, resolved_at) VALUES (?, ?, ?, ?)')
			.bind(did, handle, PDS, Date.now())
			.run();
	}
	const records = [...bundles.flatMap((entry) => entry.records), ...extra].filter(
		(record) =>
			record.uri.includes('/page.atmo.') ||
			record.uri.includes('/app.blento.') ||
			record.uri.includes('/app.bsky.actor.profile/')
	);
	await ingestRecords(
		db as never,
		records.map((record) => {
			const [, , did, collection, rkey] = record.uri.split('/');
			return createIngestEvent({
				did,
				collection,
				rkey,
				operation: 'create',
				cid: CID,
				value: record.value,
				timeUs: NOW * 1000
			});
		}),
		contrail.config
	);
	return db as unknown as D1Database;
}

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** A PDS with every record of the bundles, the AppView and api.atmo.tools. `down`: 503 there. */
function network(records: { uri: string; value: Value }[], down: string[] = []) {
	const calls: string[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			const p = url.searchParams;
			calls.push(url.href);
			if (down.some((part) => url.href.includes(part))) return json({ error: 'Down' }, 503);
			if (url.hostname === 'plc.directory') {
				const id = decodeURIComponent(url.pathname.slice(1));
				return json({
					id,
					alsoKnownAs: [],
					service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: PDS }]
				});
			}
			const method = url.pathname.split('/').pop();
			const at = (repo: string, collection: string, rkey = '') =>
				`at://${repo}/${collection}/${rkey}`;
			if (method === 'com.atproto.repo.getRecord') {
				const key = at(p.get('repo')!, p.get('collection')!, p.get('rkey')!);
				const found = records.find((record) => record.uri === key);
				return found
					? json({ uri: key, cid: CID, value: found.value })
					: json({ error: 'RecordNotFound', message: 'Could not locate record' }, 400);
			}
			if (method === 'com.atproto.repo.listRecords') {
				const prefix = at(p.get('repo')!, p.get('collection')!);
				return json({
					records: records
						.filter((record) => record.uri.startsWith(prefix))
						.map((record) => ({ uri: record.uri, cid: CID, value: record.value }))
				});
			}
			if (method === 'app.bsky.actor.getProfile' || method === 'app.bsky.actor.getProfiles') {
				const actors = p.getAll(method === 'app.bsky.actor.getProfile' ? 'actor' : 'actors');
				const profiles = actors.map((did) => ({ did, handle: 'someone.example.com' }));
				return json(method === 'app.bsky.actor.getProfile' ? profiles[0] : { profiles });
			}
			if (method === 'app.bsky.feed.getAuthorFeed') return json({ feed: [] });
			if (method === 'tools.atmo.api.getGithubProfile') {
				return json({
					login: 'octo',
					url: 'https://github.com/octo',
					totalContributions: 0,
					weeks: []
				});
			}
			return json({ error: 'NotFound' }, 404);
		})
	);
	return calls;
}

const short = (deps: RecordedDep[], did: string) =>
	deps.map(({ dep, status }) => {
		const text =
			dep.kind === 'records'
				? `records ${dep.did === did ? 'self' : dep.did} ${dep.collection}${dep.rkey ? ` ${dep.rkey}` : ''}`
				: dep.kind === 'backlinks'
					? `backlinks ${dep.subject} ${dep.source}`
					: dep.kind === 'external'
						? `external ${dep.origin} ${dep.method}`
						: `clock ${dep.at}`;
		return status === 'ok' ? text : `${text} !`;
	});

async function render(name: string, path = '/', down: string[] = []) {
	const site = bundle(name);
	const db = await index([site]);
	const calls = network(site.records, down);
	const result = await loadView({
		did: site.did,
		path,
		base: `/p/${site.handle}`,
		platform: { env: { DB: db } } as never
	});
	return { ...result, site, calls };
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(NOW));
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	clearDidDocuments();
});

describe('render dependencies', () => {
	it('bento: site and pages from the index, profile, identity, cards', async () => {
		const { render: deps, site } = await render('bento');
		expect(short(deps!.deps, site.did)).toMatchInlineSnapshot(`
			[
			  "external https://api.atmo.tools tools.atmo.api.getGithubProfile",
			  "records did:plc:5au7vnusu4omrne7yrmdzatt #identity",
			  "records did:plc:5au7vnusu4omrne7yrmdzatt app.blento.page blento.self",
			  "records did:plc:5au7vnusu4omrne7yrmdzatt app.bsky.actor.profile self",
			  "records did:plc:5au7vnusu4omrne7yrmdzatt site.standard.publication blento.self",
			  "records did:plc:lunpf3widm5yvyc6zrzidgfp #identity",
			  "records did:plc:lunpf3widm5yvyc6zrzidgfp app.blento.page blento.self",
			  "records did:plc:lunpf3widm5yvyc6zrzidgfp app.bsky.actor.profile self",
			  "records did:plc:lunpf3widm5yvyc6zrzidgfp site.standard.publication blento.self",
			  "records did:plc:mrqsymuhcjz6kl2ir7fey6dw #identity",
			  "records did:plc:mrqsymuhcjz6kl2ir7fey6dw app.blento.page blento.self",
			  "records did:plc:mrqsymuhcjz6kl2ir7fey6dw app.bsky.actor.profile self",
			  "records did:plc:mrqsymuhcjz6kl2ir7fey6dw site.standard.publication blento.self",
			  "records did:plc:nwcvxecqt5rxtcrxo2z5ivlm #identity",
			  "records did:plc:nwcvxecqt5rxtcrxo2z5ivlm app.blento.page blento.self",
			  "records did:plc:nwcvxecqt5rxtcrxo2z5ivlm app.bsky.actor.profile self",
			  "records did:plc:nwcvxecqt5rxtcrxo2z5ivlm site.standard.publication blento.self",
			  "records self #identity",
			  "records self app.bsky.actor.profile self",
			  "records self app.nearhorizon.actor.pronouns self",
			  "records self page.atmo.page",
			  "records self page.atmo.site",
			  "records did:plc:srhnkgdqsbtap3e5c5xwonux #identity",
			  "records did:plc:srhnkgdqsbtap3e5c5xwonux app.blento.page blento.self",
			  "records did:plc:srhnkgdqsbtap3e5c5xwonux app.bsky.actor.profile self",
			  "records did:plc:srhnkgdqsbtap3e5c5xwonux site.standard.publication blento.self",
			  "records did:plc:wrtksdm5jg5jcs45fyia4746 #identity",
			  "records did:plc:wrtksdm5jg5jcs45fyia4746 app.blento.page blento.self",
			  "records did:plc:wrtksdm5jg5jcs45fyia4746 app.bsky.actor.profile self",
			  "records did:plc:wrtksdm5jg5jcs45fyia4746 site.standard.publication blento.self",
			]
		`);
		expect(deps!.nextDue.toISOString()).toMatchInlineSnapshot(`"2026-12-08T18:00:00.000Z"`);
	});

	it('linktree: no sources, only its own records', async () => {
		const { render: deps, site } = await render('linktree');
		expect(short(deps!.deps, site.did)).toMatchInlineSnapshot(`
			[
			  "records self #identity",
			  "records self app.bsky.actor.profile self",
			  "records self app.nearhorizon.actor.pronouns self",
			  "records self page.atmo.page",
			  "records self page.atmo.site",
			]
		`);
		expect(deps!.nextDue.toISOString()).toMatchInlineSnapshot(`"2026-12-09T12:00:00.000Z"`);
	});

	it('sections: posts and documents', async () => {
		const { render: deps, site } = await render('sections');
		expect(short(deps!.deps, site.did)).toMatchInlineSnapshot(`
			[
			  "records self #identity",
			  "records self app.bsky.actor.profile self",
			  "records self app.nearhorizon.actor.pronouns self",
			  "records self page.atmo.page",
			  "records self page.atmo.site",
			  "records self site.standard.document",
			  "records self site.standard.publication 3mfxpub22222a",
			  "records did:plc:z72i7hdynmk6r22z27h6tvur app.bsky.feed.post",
			  "records did:plc:z72i7hdynmk6r22z27h6tvur app.bsky.feed.repost",
			]
		`);
		expect(deps!.nextDue.toISOString()).toMatchInlineSnapshot(`"2026-12-08T18:00:00.000Z"`);
	});

	it('multipage: an item page and its document', async () => {
		const site = bundle('multipage');
		const document = site.records.find((record) =>
			record.uri.includes('/site.standard.document/')
		)!;
		const pages = site.records.filter((record) => record.uri.includes('/page.atmo.page/'));
		const blog = pages.find((page) => String(page.value.path).includes(':'));
		const path = String(blog!.value.path).replace(/:[a-z]+/, document.uri.split('/').pop()!);
		const home = await render('multipage');
		expect(short(home.render!.deps, site.did)).toMatchInlineSnapshot(`
			[
			  "external https://api.atmo.tools tools.atmo.api.getGithubProfile",
			  "records self #identity",
			  "records self app.bsky.actor.profile self",
			  "records self app.bsky.feed.post 3mfxpost2222a",
			  "records self app.nearhorizon.actor.pronouns self",
			  "records self page.atmo.page",
			  "records self page.atmo.site",
			  "records self site.standard.document",
			]
		`);
		const item = await render('multipage', path);
		expect(short(item.render!.deps, site.did)).toMatchInlineSnapshot(`
			[
			  "records self #identity",
			  "records self app.bsky.actor.profile self",
			  "records self app.nearhorizon.actor.pronouns self",
			  "records self page.atmo.page",
			  "records self page.atmo.site",
			  "records self site.standard.document 3mfxdoc22222a",
			  "records self site.standard.publication 3mfxpub22222a",
			]
		`);
	});

	it('a legacy site converted on read: its app.blento.* collections', async () => {
		const legacy = JSON.parse(
			readFileSync(
				new URL(
					'../../../../../packages/legacy-migrate/fixtures/bento/legacy.json',
					import.meta.url
				),
				'utf8'
			)
		) as Record<string, { uri: string; value: Value }[]> & { did: Did };
		const records = ['cards', 'sections', 'nodes', 'pages', 'publications'].flatMap(
			(name) => legacy[name] ?? []
		);
		const site = { did: legacy.did, handle: 'legacy.example.com', records };
		const db = await index([site]);
		network(records);
		const result = await loadView({
			did: site.did,
			path: '/',
			base: '/p/legacy.example.com',
			platform: { env: { DB: db } } as never
		});
		const own = short(result.render!.deps, site.did).filter((line) =>
			line.startsWith('records self')
		);
		expect(own).toEqual([
			'records self #identity',
			'records self app.blento.card',
			'records self app.blento.node',
			'records self app.blento.page',
			'records self app.blento.section',
			'records self app.bsky.actor.profile self',
			'records self app.nearhorizon.actor.pronouns self',
			'records self page.atmo.page',
			'records self page.atmo.site',
			'records self site.standard.publication blento.self'
		]);
	});

	it('a failed source is unavailable and makes the page due for a retry', async () => {
		const { render: deps, site } = await render('bento', '/', ['tools.atmo.api.getGithubProfile']);
		expect(short(deps!.deps, site.did).filter((line) => line.endsWith('!'))).toEqual([
			'external https://api.atmo.tools tools.atmo.api.getGithubProfile !'
		]);
		expect(deps!.nextDue.getTime() - NOW).toBe(15 * 60_000);
	});

	it('the editor (records handed in) records nothing', async () => {
		const site = bundle('multipage');
		const db = await index([site]);
		network(site.records);
		const atmo = site.records.filter((record) => record.uri.includes('/page.atmo.'));
		const self = atmo.find((record) => record.uri.endsWith('/page.atmo.site/self'))!;
		const result = await loadView({
			did: site.did,
			path: '/',
			base: '',
			platform: { env: { DB: db } } as never,
			loaded: {
				site: self.value,
				pages: atmo
					.filter((record) => record.uri.includes('/page.atmo.page/'))
					.map((record) => ({ uri: record.uri, value: record.value })),
				migrated: true,
				todo: [],
				known: []
			}
		});
		expect(result.render).toBeUndefined();
	});
});

describe('old loaders (coarse)', () => {
	const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const HOST = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
	const card = (cardType: string, cardData: Value = {}) => ({ cardType, cardData }) as never;

	it('RSVPs, friends, Semble and Grain by what they read; a failed loader is unavailable', () => {
		const deps = depRecorder();
		oldLoaderDeps(
			[
				card('upcomingRsvps'),
				card('friends', { friends: [HOST, 'not-a-did'] }),
				card('sembleCollection', { handle: 'bob.example.com', collectionRkey: '3kcol' }),
				card('grain-gallery', { galleryUri: `at://${HOST}/social.grain.gallery/3kgal` }),
				card('lastfmProfile')
			],
			{
				upcomingRsvps: {
					rsvps: [
						{
							eventUri: `at://${HOST}/community.lexicon.calendar.event/3kev`,
							hostDid: HOST,
							event: { startsAt: '2026-12-10T18:00:00Z', endsAt: '2026-12-10T20:00:00Z' }
						}
					]
				},
				friends: [],
				sembleCollection: {
					'bob.example.com/3kcol': {
						cards: [{ uri: `at://${HOST}/network.cosmik.card/3kc` }]
					}
				}
				// grain-gallery and lastfmProfile failed
			},
			{ did: DID, now: NOW },
			deps
		);
		expect(short(deps.list(), DID)).toEqual([
			'clock 2026-12-10T20:00:00.000Z',
			'external loadData lastfmProfile !',
			'records self community.lexicon.calendar.rsvp',
			// Read by Grain too, which failed: one failed read marks it.
			`records ${HOST} #identity !`,
			`records ${HOST} app.blento.page blento.self`,
			`records ${HOST} app.bsky.actor.profile self`,
			`records ${HOST} community.lexicon.calendar.event 3kev`,
			`records ${HOST} network.cosmik.card`,
			`records ${HOST} network.cosmik.collection 3kcol`,
			`records ${HOST} network.cosmik.collectionLink`,
			`records ${HOST} site.standard.publication blento.self`,
			`records ${HOST} social.grain.gallery 3kgal !`,
			`records ${HOST} social.grain.gallery.item !`
		]);
	});
});
