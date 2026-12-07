/**
 * `blentoOrBskyProfiles` gives what `getBlentoOrBskyProfile` gave for each DID, with batched
 * AppView reads and the Blento page from the index where it can tell.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { D1Database } from '@cloudflare/workers-types';
import type { Did } from '@atcute/lexicons';

vi.mock('$app/env/public', () => ({ PUBLIC_HANDLE_RESOLVER_URL: '' }));
vi.mock('./settings', () => ({
	PLC_URL: 'https://plc.directory',
	BSKY_API_URL: 'https://public.api.bsky.app',
	CDN_URL: 'https://cdn.bsky.app'
}));
vi.mock('./auth.svelte', () => ({ user: {} }));

const { sqliteD1 } = await import('../../test/d1.ts');
const { blentoOrBskyProfiles } = await import('./profiles.ts');
const { getBlentoOrBskyProfile } = await import('./methods.ts');
const { clearDidDocuments } = await import('./did-documents.ts');

/** A valid did:plc (base32: letters and 2–7) for each number. */
const did = (n: number) =>
	`did:plc:${[...String(n)]
		.map((d) => 'bcdefghijk'[Number(d)])
		.join('')
		.padStart(24, 'a')}` as Did;
const PDS = 'https://pds.example.com';
const ICON = { $type: 'blob', ref: { $link: 'bafkicon' }, mimeType: 'image/png', size: 1 };

/** Repositories on the PDS: DID → collection/rkey → value. */
let repos: Map<string, Record<string, unknown>>;
let calls: string[];

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const bsky = (d: string) => ({
	did: d,
	handle: `${d.slice(-4)}.test`,
	displayName: `Name ${d.slice(-4)}`,
	avatar: `https://cdn/${d}`
});

function network() {
	return vi.fn(async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		calls.push(url.pathname.split('/').pop()!);
		const p = url.searchParams;
		if (url.hostname === 'plc.directory') {
			const id = decodeURIComponent(url.pathname.slice(1));
			return json({ id, service: [{ id: '#atproto_pds', serviceEndpoint: PDS }] });
		}
		if (url.pathname.endsWith('app.bsky.actor.getProfiles')) {
			return json({
				profiles: p
					.getAll('actors')
					.filter((d) => d !== did(9))
					.map(bsky)
			});
		}
		if (url.pathname.endsWith('app.bsky.actor.getProfile')) {
			const actor = p.get('actor')!;
			return actor === did(9) ? json({ error: 'NotFound' }, 400) : json(bsky(actor));
		}
		if (url.pathname.endsWith('com.atproto.repo.getRecord')) {
			const value = repos.get(p.get('repo')!)?.[`${p.get('collection')}/${p.get('rkey')}`];
			return value
				? json({ uri: 'at://x', cid: 'c', value })
				: json({ error: 'RecordNotFound', message: 'Could not locate record' }, 400);
		}
		if (url.pathname.endsWith('com.atproto.repo.describeRepo')) {
			return json({ handle: 'nine.test', did: p.get('repo') });
		}
		return json({ error: 'NotFound' }, 404);
	});
}

function index() {
	const { db, sqlite } = sqliteD1(new URL('../../../migrations/subdomains/', import.meta.url));
	for (const name of ['card', 'section', 'node', 'page', 'publication']) {
		sqlite.exec(
			`CREATE TABLE records_${name} (uri TEXT PRIMARY KEY, did TEXT NOT NULL, rkey TEXT NOT NULL, cid TEXT, record TEXT, time_us INTEGER NOT NULL DEFAULT 0, indexed_at INTEGER NOT NULL DEFAULT 0)`
		);
	}
	sqlite.exec('CREATE TABLE _contrail_meta (key TEXT PRIMARY KEY, value TEXT)');
	const add = (name: string, d: string, collection: string, rkey: string, value: unknown) =>
		sqlite
			.prepare(`INSERT INTO records_${name} (uri, did, rkey, record) VALUES (?, ?, ?, ?)`)
			.run(`at://${d}/${collection}/${rkey}`, d, rkey, JSON.stringify(value));
	return { db: db as unknown as D1Database, sqlite, add };
}

beforeEach(() => {
	clearDidDocuments();
	calls = [];
	repos = new Map();
	vi.stubGlobal('fetch', network());
});
afterEach(() => vi.unstubAllGlobals());

describe('blentoOrBskyProfiles', () => {
	it('matches getBlentoOrBskyProfile for every kind of account, without an index', async () => {
		// 1: page record; 2: publication only; 3: neither; 9: no Bluesky profile.
		repos.set(did(1), {
			'app.blento.page/blento.self': { name: 'Page One', icon: ICON, url: 'https://one.example' }
		});
		repos.set(did(2), {
			'site.standard.publication/blento.self': { name: 'Pub Two', url: 'https://two.example' }
		});
		const dids = [did(1), did(2), did(3), did(9)];
		const batched = await blentoOrBskyProfiles(dids);
		for (const d of dids) {
			expect(batched.get(d)).toEqual(await getBlentoOrBskyProfile({ did: d }));
		}
	});

	it('asks the AppView 25 at a time', async () => {
		const dids = Array.from({ length: 30 }, (_, i) => did(100 + i));
		await blentoOrBskyProfiles(dids);
		expect(calls.filter((c) => c === 'app.bsky.actor.getProfiles')).toHaveLength(2);
		expect(calls).not.toContain('app.bsky.actor.getProfile');
	});

	it('takes the Blento page from the index, and reads no PDS for accounts without Blento records', async () => {
		const { db, add, sqlite } = index();
		// 1: indexed page; 2: indexed publication; 3: Blento cards, nothing indexed (PDS asked);
		// 4: no Blento records at all; 5: cards, and a recent not-found for the publication.
		add('page', did(1), 'app.blento.page', 'blento.self', { name: 'Page One', icon: ICON });
		add('publication', did(2), 'site.standard.publication', 'blento.self', { name: 'Pub Two' });
		add('card', did(3), 'app.blento.card', '3k1', {});
		add('card', did(5), 'app.blento.card', '3k2', {});
		sqlite
			.prepare('INSERT INTO _contrail_meta VALUES (?, ?)')
			.run(
				`profile-miss:at://${did(5)}/site.standard.publication/blento.self`,
				String(Date.now() + 86_000_000)
			);
		repos.set(did(1), { 'app.blento.page/blento.self': { name: 'Page One', icon: ICON } });
		repos.set(did(2), { 'site.standard.publication/blento.self': { name: 'Pub Two' } });
		repos.set(did(3), { 'app.blento.page/blento.self': { name: 'Three' } });
		const dids = [did(1), did(2), did(3), did(4), did(5)];
		const expected = await Promise.all(dids.map((d) => getBlentoOrBskyProfile({ did: d })));
		calls = [];
		const batched = await blentoOrBskyProfiles(dids, { db });
		expect(dids.map((d) => batched.get(d))).toEqual(expected);
		// Only account 3 needed its PDS (page and publication at once).
		expect(calls.filter((c) => c === 'com.atproto.repo.getRecord')).toHaveLength(2);
	});
});
