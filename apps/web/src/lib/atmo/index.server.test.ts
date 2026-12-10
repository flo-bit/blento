/**
 * `page.atmo.site` and `page.atmo.page` from the index (docs/phase-2.md, PR 4): the loader reads a
 * site from D1 without asking the PDS, falls back to the PDS only when the index cannot answer,
 * stores only records the format accepts, and lists sites newest first.
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createIngestEvent, ingestRecords } from '@atmo-dev/contrail';
import { createSqliteDatabase } from '@atmo-dev/contrail/sqlite';
import type { D1Database } from '@cloudflare/workers-types';
import type { Did } from '@atcute/lexicons';
import { readFileSync } from 'node:fs';

/** The kit's fixture sites (`@atmo-dev/kit/page/fixtures`). */
const FIXTURES = new URL(
	'../',
	pathToFileURL(
		createRequire(import.meta.url).resolve('@atmo-dev/kit/page/fixtures/bento/bundle.json')
	)
);

const { contrail, getServerClient } = await import('#lib/contrail/index.ts');
const { loadSite } = await import('./view.server.ts');
const { clearDidDocuments } = await import('#lib/atproto/did-documents.ts');

const SITE_DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa' as Did;
const OTHER = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb' as Did;
const PDS = 'https://pds.example.com';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const NOW = Date.parse('2026-12-07T12:00:00Z') * 1000;

type Value = Record<string, unknown>;
const uri = (did: string, collection: string, rkey: string) => `at://${did}/${collection}/${rkey}`;
const site = (did: string, home: string, updatedAt: string, extra: Value = {}): Value => ({
	$type: 'page.atmo.site',
	home: uri(did, 'page.atmo.page', home),
	updatedAt,
	...extra
});
const page = (did: string, path: string, extra: Value = {}): Value => ({
	$type: 'page.atmo.page',
	site: uri(did, 'page.atmo.site', 'self'),
	path,
	sections: [],
	...extra
});

function event(did: string, collection: string, rkey: string, value: Value) {
	return createIngestEvent({
		did,
		collection,
		rkey,
		operation: 'create',
		cid: CID,
		value,
		timeUs: NOW
	});
}

/** A fresh index; `bootstrapped`: loaded from an Alluvium export that carried page.atmo.*. */
async function index({ bootstrapped }: { bootstrapped: boolean }) {
	const db = createSqliteDatabase(':memory:');
	await contrail.init(db);
	if (bootstrapped) {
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
	}
	// The legacy collections of both accounts are loaded: their reads never go to the PDS.
	for (const did of [SITE_DID, OTHER]) {
		for (const name of ['card', 'section', 'node', 'page']) {
			await db
				.prepare('INSERT INTO backfills (did, collection, completed) VALUES (?, ?, 1)')
				.bind(did, `app.blento.${name}`)
				.run();
		}
		await db
			.prepare('INSERT INTO identities (did, handle, pds, resolved_at) VALUES (?, ?, ?, ?)')
			.bind(did, `${did.slice(-4)}.test`, PDS, Date.now())
			.run();
	}
	return db as unknown as D1Database;
}

/** The network: a PLC directory and one PDS holding `repo`. Every request is counted. */
function network(repo: Record<string, Value> = {}) {
	const calls: string[] = [];
	const json = (body: unknown, status = 200) =>
		new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			const p = url.searchParams;
			calls.push([url.pathname.split('/').pop(), p.get('collection')].filter(Boolean).join(' '));
			if (url.hostname === 'plc.directory') {
				const id = decodeURIComponent(url.pathname.slice(1));
				return json({
					id,
					alsoKnownAs: [],
					service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: PDS }]
				});
			}
			if (url.pathname.endsWith('com.atproto.repo.getRecord')) {
				const key = uri(p.get('repo')!, p.get('collection')!, p.get('rkey')!);
				return repo[key]
					? json({ uri: key, cid: CID, value: repo[key] })
					: json({ error: 'RecordNotFound', message: 'Could not locate record' }, 400);
			}
			if (url.pathname.endsWith('com.atproto.repo.listRecords')) {
				const prefix = uri(p.get('repo')!, p.get('collection')!, '');
				return json({
					records: Object.entries(repo)
						.filter(([key]) => key.startsWith(prefix))
						.map(([key, value]) => ({ uri: key, cid: CID, value }))
				});
			}
			return json({ error: 'NotFound' }, 404);
		})
	);
	return calls;
}

afterEach(() => {
	vi.unstubAllGlobals();
	clearDidDocuments();
});

describe('page.atmo from the index', () => {
	it('reads a stored site and all its pages from D1, with no request to the PDS', async () => {
		const db = await index({ bootstrapped: true });
		await ingestRecords(
			db as never,
			[
				event(SITE_DID, 'page.atmo.site', 'self', site(SITE_DID, 'home', '2026-12-07T10:00:00Z')),
				event(SITE_DID, 'page.atmo.page', 'home', page(SITE_DID, '/')),
				event(SITE_DID, 'page.atmo.page', 'about', page(SITE_DID, '/about')),
				// A page of another site of the same account is not one of this site's pages.
				event(SITE_DID, 'page.atmo.page', 'other', {
					...page(SITE_DID, '/x'),
					site: uri(SITE_DID, 'page.atmo.site', 'second')
				})
			],
			contrail.config
		);
		const calls = network();
		const loaded = await loadSite(SITE_DID, db, '/', undefined);
		expect(calls).toEqual([]);
		expect(loaded.migrated).toBe(true);
		expect(loaded.complete).toBe(true);
		expect(loaded.site.home).toBe(uri(SITE_DID, 'page.atmo.page', 'home'));
		expect(loaded.pages.map((entry) => entry.uri).sort()).toEqual([
			uri(SITE_DID, 'page.atmo.page', 'about'),
			uri(SITE_DID, 'page.atmo.page', 'home')
		]);
	});

	it('converts a legacy site without asking its PDS for site/self', async () => {
		const db = await index({ bootstrapped: true });
		const calls = network();
		const loaded = await loadSite(OTHER, db, '/', undefined);
		// Only the legacy publication (not indexed for this test account) is read.
		expect(calls.filter((call) => call.includes('page.atmo'))).toEqual([]);
		expect(loaded.migrated).toBe(false);
	});

	it('stores only records the format accepts; an invalid update removes the stored one', async () => {
		const db = await index({ bootstrapped: true });
		const valid = page(SITE_DID, '/');
		await ingestRecords(
			db as never,
			[
				event(SITE_DID, 'page.atmo.site', 'self', site(SITE_DID, 'home', '2026-12-07T10:00:00Z')),
				event(SITE_DID, 'page.atmo.page', 'home', valid),
				// Not a page path; a duplicate node id.
				event(SITE_DID, 'page.atmo.page', 'bad1', page(SITE_DID, 'no-slash')),
				event(SITE_DID, 'page.atmo.page', 'bad2', {
					...page(SITE_DID, '/two'),
					sections: [
						{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'x' } },
						{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'y' } }
					]
				}),
				// No `home`: not a site record.
				event(OTHER, 'page.atmo.site', 'self', { $type: 'page.atmo.site', name: 'x' })
			],
			contrail.config
		);
		const rows = async (name: string) =>
			(await contrail.query(name, {}, db as never)).records.map((row) => row.uri).sort();
		expect(await rows('atmoPage')).toEqual([uri(SITE_DID, 'page.atmo.page', 'home')]);
		expect(await rows('atmoSite')).toEqual([uri(SITE_DID, 'page.atmo.site', 'self')]);

		await ingestRecords(
			db as never,
			[
				createIngestEvent({
					did: SITE_DID,
					collection: 'page.atmo.page',
					rkey: 'home',
					operation: 'update',
					cid: 'bafyreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy',
					value: { ...valid, path: 'broken' },
					timeUs: NOW + 1
				})
			],
			contrail.config
		);
		expect(await rows('atmoPage')).toEqual([]);
	});

	it('reads a DID the index has not loaded through the PDS once, then from D1', async () => {
		const db = await index({ bootstrapped: false });
		const calls = network({
			[uri(SITE_DID, 'page.atmo.site', 'self')]: site(SITE_DID, 'home', '2026-12-07T10:00:00Z'),
			[uri(SITE_DID, 'page.atmo.page', 'home')]: page(SITE_DID, '/')
		});
		const first = await loadSite(SITE_DID, db, '/', undefined);
		expect(first.migrated).toBe(true);
		expect(first.pages).toHaveLength(1);
		// Contrail's read-through: one listing per collection.
		expect(calls.filter((call) => call.startsWith('com.atproto.repo.listRecords')).sort()).toEqual([
			'com.atproto.repo.listRecords page.atmo.page',
			'com.atproto.repo.listRecords page.atmo.site'
		]);
		calls.length = 0;
		const again = await loadSite(SITE_DID, db, '/', undefined);
		expect(calls).toEqual([]);
		expect(again.site).toEqual(first.site);
	});

	it('falls back to the PDS when the index cannot answer', async () => {
		const broken = {
			prepare() {
				throw new Error('D1 is down');
			},
			batch() {
				throw new Error('D1 is down');
			}
		} as unknown as D1Database;
		const calls = network({
			[uri(SITE_DID, 'page.atmo.site', 'self')]: site(SITE_DID, 'home', '2026-12-07T10:00:00Z'),
			[uri(SITE_DID, 'page.atmo.page', 'home')]: page(SITE_DID, '/')
		});
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const loaded = await loadSite(SITE_DID, broken, '/', undefined);
		expect(loaded.migrated).toBe(true);
		expect(calls).toContain('com.atproto.repo.getRecord page.atmo.site');
	});
});

describe('app.blento.atmoSite.listRecords', () => {
	it('refuses an updatedAt more than a day ahead, which would head the listing for ever', async () => {
		const db = await index({ bootstrapped: true });
		const ahead = new Date(Date.now() + 2 * 86_400_000).toISOString();
		const soon = new Date(Date.now() + 3_600_000).toISOString();
		await ingestRecords(
			db as never,
			[
				event(SITE_DID, 'page.atmo.site', 'self', site(SITE_DID, 'h', '9999-01-01T00:00:00Z')),
				event(OTHER, 'page.atmo.site', 'self', site(OTHER, 'h', ahead)),
				event(SITE_DID, 'page.atmo.page', 'h', page(SITE_DID, '/', { updatedAt: ahead })),
				event(OTHER, 'page.atmo.page', 'h', page(OTHER, '/', { updatedAt: soon }))
			],
			contrail.config
		);
		const rows = async (name: string) =>
			(await contrail.query(name, {}, db as never)).records.map((row) => row.uri);
		expect(await rows('atmoSite')).toEqual([]);
		// A clock an hour off is fine.
		expect(await rows('atmoPage')).toEqual([uri(OTHER, 'page.atmo.page', 'h')]);
	});

	it('lists sites newest first by updatedAt, a page at a time', async () => {
		const db = await index({ bootstrapped: true });
		const dids = ['c', 'd', 'e'].map((c) => `did:plc:${c.repeat(24)}`);
		await ingestRecords(
			db as never,
			[
				event(dids[0], 'page.atmo.site', 'self', site(dids[0], 'h', '2026-12-01T00:00:00Z')),
				event(dids[1], 'page.atmo.site', 'self', site(dids[1], 'h', '2026-12-03T00:00:00Z')),
				event(dids[2], 'page.atmo.site', 'self', site(dids[2], 'h', '2026-12-02T00:00:00Z'))
			],
			contrail.config
		);
		const client = getServerClient(db);
		const seen: string[] = [];
		let cursor: string | undefined;
		do {
			const res = await client.get('app.blento.atmoSite.listRecords', {
				params: { sort: 'updatedAt', order: 'desc', limit: 2, cursor }
			});
			if (!res.ok) throw new Error(String(res.status));
			seen.push(...res.data.records.map((record) => record.did));
			cursor = res.data.cursor;
		} while (cursor);
		expect(seen).toEqual([dids[1], dids[2], dids[0]]);
	});
});

describe('the format fixtures', () => {
	const bundles = ['bento', 'linktree', 'sections', 'multipage'].map(
		(name) =>
			JSON.parse(readFileSync(new URL(`${name}/bundle.json`, FIXTURES), 'utf8')) as {
				did: Did;
				records: { uri: string; value: Value }[];
			}
	);

	it('pass ingest validation and come back from the index as stored', async () => {
		const db = await index({ bootstrapped: true });
		for (const bundle of bundles) {
			const atmo = bundle.records.filter((record) => record.uri.includes('/page.atmo.'));
			await ingestRecords(
				db as never,
				atmo.map((record) => {
					const [, , did, collection, rkey] = record.uri.split('/');
					return event(did, collection, rkey, record.value);
				}),
				contrail.config
			);
			network();
			const loaded = await loadSite(bundle.did, db, '/', undefined);
			const site = atmo.find((record) => record.uri.endsWith('/page.atmo.site/self'))!;
			expect(loaded.migrated).toBe(true);
			expect(loaded.site).toEqual(site.value);
			const pages = atmo.filter(
				(record) =>
					record.uri.includes('/page.atmo.page/') &&
					record.value.site === `at://${bundle.did}/page.atmo.site/self`
			);
			expect(Object.fromEntries(loaded.pages.map((entry) => [entry.uri, entry.value]))).toEqual(
				Object.fromEntries(pages.map((record) => [record.uri, record.value]))
			);
		}
	});
});
