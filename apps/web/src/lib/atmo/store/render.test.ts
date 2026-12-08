/**
 * The page store's write side (planning/page-cache.md §1, §2, §9), with a scripted renderer in
 * place of the Worker: what is written to KV and D1, what is skipped, and when an old copy stays.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqliteDatabase } from '@atmo-dev/contrail/sqlite';
import { gunzipSync } from 'node:zlib';
import type { D1Database } from '@cloudflare/workers-types';
import type { RecordedDep } from '@blento/sources';

vi.mock('#lib/atproto/did-documents.ts', () => ({
	getDidDocument: async () => ({ alsoKnownAs: ['at://alice.example.com'] }),
	claimedHandle: () => 'alice.example.com'
}));

const { renderSite, pageKey, RENDER_VERSION } = await import('./render.ts');
const { setInternal, report, INTERNAL_HEADER } = await import('./internal.ts');
const { enqueue, isRenderMessage, siteDids } = await import('./queue.ts');
const { ensureRenderTables } = await import('./schema.ts');

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-08T12:00:00Z');

function memoryKv() {
	const data = new Map<string, { value: ArrayBuffer; metadata: unknown }>();
	return {
		data,
		writes: 0,
		async put(key: string, value: ArrayBuffer, options?: { metadata?: unknown }) {
			this.writes++;
			data.set(key, { value, metadata: options?.metadata });
		},
		async delete(key: string) {
			data.delete(key);
		},
		async get(key: string) {
			return data.get(key)?.value ?? null;
		}
	};
}

const ok = (dep: RecordedDep['dep']): RecordedDep => ({ dep, status: 'ok' });
const down = (dep: RecordedDep['dep']): RecordedDep => ({ dep, status: 'unavailable' });
const own = (collection: string) => ({ kind: 'records' as const, did: DID, collection });
const github = { kind: 'external' as const, origin: 'https://api.atmo.tools', method: 'x' };

interface Page {
	status?: number;
	html?: string;
	deps?: RecordedDep[];
	links?: string[];
}

/** The site as the scripted renderer serves it, by path (`/__atmo-not-found` for `!404`). */
let site: Record<string, Page> = {};
let renders: string[] = [];

function install() {
	const token = 'test-token';
	setInternal({
		token,
		render: async (request) => {
			const url = new URL(request.url);
			const path = url.pathname.replace(/^\/p\/[^/]+/, '') || '/';
			renders.push(`${request.headers.get('x-custom-domain') ?? url.host} ${path}`);
			const page = site[path] ?? { status: 404, html: 'not found' };
			if (page.deps) {
				report(request, {
					deps: page.deps,
					nextDue: new Date(NOW + 24 * HOUR),
					links: page.links ?? []
				});
			}
			return new Response(page.html ?? '', {
				status: page.status ?? 200,
				headers: {
					'content-type': 'text/html',
					'content-security-policy-report-only': "script-src 'self' 'sha256-abc='"
				}
			});
		}
	});
	return token;
}

let db: D1Database;
let kv: ReturnType<typeof memoryKv>;
let clock = NOW;
const run = (options: Parameters<typeof renderSite>[2] = {}) =>
	renderSite(DID, { kv: kv as never, db }, { now: () => clock, ...options });
const row = () =>
	db.prepare('SELECT * FROM render_site WHERE did = ?').bind(DID).first<Record<string, unknown>>();

beforeEach(async () => {
	db = createSqliteDatabase(':memory:') as unknown as D1Database;
	kv = memoryKv();
	clock = NOW;
	renders = [];
	install();
	site = {
		'/': {
			html: '<p>home</p>',
			deps: [ok(own('page.atmo.site')), ok(own('page.atmo.page')), ok(github)],
			links: ['/p/alice.example.com/about']
		},
		'/about': { html: '<p>about</p>', deps: [ok(own('page.atmo.page'))] },
		'/__atmo-not-found': { status: 404, html: '<p>404</p>', deps: [ok(own('page.atmo.site'))] }
	};
});
afterEach(() => setInternal(undefined));

describe('renderSite', () => {
	it('stores every path gzip’d with its metadata, and the site’s rows', async () => {
		const result = await run();
		expect(result.outcome).toBe('stored');
		expect([...kv.data.keys()].sort()).toEqual([
			pageKey(DID, 'c', '!404'),
			pageKey(DID, 'c', '/'),
			pageKey(DID, 'c', '/about')
		]);
		expect(pageKey(DID, 'c', '/')).toBe(`page:${RENDER_VERSION}:${DID}:c:/`);
		const home = kv.data.get(pageKey(DID, 'c', '/'))!;
		expect(gunzipSync(Buffer.from(home.value)).toString()).toBe('<p>home</p>');
		expect(home.metadata).toMatchObject({
			did: DID,
			renderedAt: NOW,
			etag: expect.stringMatching(/^[0-9a-f]{64}$/),
			csp: { scripts: ['sha256-abc='], styles: [], reportOnly: true }
		});
		expect(await row()).toMatchObject({
			variants: '["c"]',
			render_version: RENDER_VERSION,
			fail_count: 0,
			status: 'ok',
			// GitHub: 6 h.
			next_due: NOW + 6 * HOUR
		});
		const deps = await db.prepare('SELECT did, collection, rkey FROM render_dep').all();
		expect(deps.results).toEqual([
			{ did: DID, collection: 'page.atmo.page', rkey: '' },
			{ did: DID, collection: 'page.atmo.site', rkey: '' }
		]);
	});

	it('writes nothing to KV when nothing changed, and only the page that changed', async () => {
		await run();
		const writes = kv.writes;
		expect((await run()).outcome).toBe('unchanged');
		expect(kv.writes).toBe(writes);
		site['/about'] = { ...site['/about'], html: '<p>about, edited</p>' };
		const result = await run();
		expect(result.outcome).toBe('stored');
		expect(kv.writes).toBe(writes + 1);
		expect(result.pages.filter((page) => page.written).map((page) => page.path)).toEqual([
			'/about'
		]);
	});

	it('deletes the copy of a path the site no longer has', async () => {
		await run();
		site['/'].links = [];
		delete site['/about'];
		await run();
		expect(kv.data.has(pageKey(DID, 'c', '/about'))).toBe(false);
	});

	it('keeps the old copy when a source that answered before fails now (§9)', async () => {
		await run();
		const before = kv.data.get(pageKey(DID, 'c', '/'))!.metadata;
		site['/'] = { ...site['/'], html: '<p>home without github</p>' };
		site['/'].deps = [ok(own('page.atmo.site')), ok(own('page.atmo.page')), down(github)];
		const result = await run();
		expect(result.outcome).toBe('kept');
		expect(kv.data.get(pageKey(DID, 'c', '/'))!.metadata).toBe(before);
		expect(await row()).toMatchObject({ fail_count: 1, next_due: NOW + 15 * 60_000 });
		// Again: the retry backs off.
		clock += 15 * 60_000;
		await run();
		expect(await row()).toMatchObject({ fail_count: 2, next_due: clock + 30 * 60_000 });
		// After a day of failures the new render is taken.
		clock = NOW + 25 * HOUR;
		expect((await run()).outcome).toBe('stored');
		expect(gunzipSync(Buffer.from(kv.data.get(pageKey(DID, 'c', '/'))!.value)).toString()).toBe(
			'<p>home without github</p>'
		);
	});

	it('keeps the old copy whenever the site’s own records cannot be read', async () => {
		await run();
		site['/'].deps = [down(own('page.atmo.site')), ok(own('page.atmo.page'))];
		clock = NOW + 48 * HOUR;
		expect((await run()).outcome).toBe('kept');
		site['/'] = { status: 500, html: 'error' };
		expect((await run()).outcome).toBe('kept');
	});

	it('takes a first render even with a failed source', async () => {
		site['/'].deps = [ok(own('page.atmo.site')), down(github)];
		expect((await run()).outcome).toBe('stored');
		expect(await row()).toMatchObject({ fail_count: 1 });
	});

	it('a DID without a site stores nothing', async () => {
		site = {};
		expect((await run()).outcome).toBe('gone');
		expect(kv.data.size).toBe(0);
	});

	it('skips a site that is gone or banned', async () => {
		await ensureRenderTables(db);
		await db
			.prepare(
				"INSERT INTO render_site (did, variants, paths, next_due, status) VALUES (?, '[]', '[]', 0, 'banned')"
			)
			.bind(DID)
			.run();
		expect((await run()).outcome).toBe('skipped');
		expect(renders).toEqual([]);
	});

	it('renders through the internal renderer, with the isolate’s token', async () => {
		let seen: string | null = null;
		setInternal({
			token: 'secret-token',
			render: async (request) => {
				seen = request.headers.get(INTERNAL_HEADER);
				return new Response('', { status: 404 });
			}
		});
		await run();
		expect(seen).toBe('secret-token');
	});
});

describe('queue', () => {
	it('enqueues each site once until it was rendered', async () => {
		const sent: unknown[] = [];
		const queue = { sendBatch: async (batch: { body: unknown }[]) => void sent.push(...batch) };
		expect(await enqueue(db, queue, [DID], 'batch', { now: NOW })).toBe(1);
		expect(await enqueue(db, queue, [DID], 'batch', { now: NOW + 1000 })).toBe(0);
		expect(sent).toEqual([{ body: { did: DID, reason: 'batch' } }]);
		// Rendering clears the mark; the queued row has no copy yet, so it counts as new.
		expect((await run()).outcome).toBe('stored');
		expect(await row()).toMatchObject({ queued_at: null });
		expect(await enqueue(db, queue, [DID], 'batch', { now: NOW + 2000 })).toBe(1);
	});

	it('checks messages', () => {
		expect(isRenderMessage({ did: DID, reason: 'batch' })).toBe(true);
		expect(isRenderMessage({ did: DID, reason: 'batch', paths: ['/a'] })).toBe(true);
		expect(isRenderMessage({ did: 'alice.example.com', reason: 'batch' })).toBe(false);
		expect(isRenderMessage({ did: DID, reason: 'batch', paths: [1] })).toBe(false);
	});

	it('lists the DIDs with site records', async () => {
		const sqlite = db as unknown as D1Database;
		for (const table of ['records_card', 'records_page', 'records_atmoSite']) {
			await sqlite.prepare(`CREATE TABLE ${table} (did TEXT)`).run();
		}
		await sqlite.prepare("INSERT INTO records_card VALUES ('did:plc:b'), ('did:plc:a')").run();
		await sqlite.prepare("INSERT INTO records_atmoSite VALUES ('did:plc:c'), ('did:plc:a')").run();
		expect(await siteDids(sqlite)).toEqual(['did:plc:a', 'did:plc:b', 'did:plc:c']);
		expect(await siteDids(sqlite, { after: 'did:plc:a', limit: 1 })).toEqual(['did:plc:b']);
	});
});
