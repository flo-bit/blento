/**
 * The page store's write side (planning/page-cache.md §1, §2, §9), with a scripted renderer in
 * place of the Worker: what is written to KV and D1, what is skipped, and when an old copy stays.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqliteDatabase } from '@atmo-dev/contrail/sqlite';
import { gunzipSync } from 'node:zlib';
import type { D1Database } from '@cloudflare/workers-types';
import type { RecordedDep } from '@blento/sources';

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const BOB = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
/** The handle the DID document claims; `actors` says which DID it really leads to. */
const claimed = vi.hoisted(() => ({ handle: 'alice.example.com' as string | undefined }));

/** Set: the DID document lookup fails with this (`notFound`: a 404/410). */
const documentError = vi.hoisted(() => ({ error: undefined as unknown }));
vi.mock('#lib/atproto/did-documents.ts', () => ({
	getDidDocument: async () => {
		if (documentError.error) throw documentError.error;
		return {};
	},
	claimedHandle: () => claimed.handle
}));

const {
	renderSite,
	pageKey,
	RENDER_VERSION,
	RENDERS_PER_MESSAGE,
	variantsOf,
	domainKey,
	markGone
} = await import('./render.ts');
const { domainActivated, domainRemoved } = await import('./domains.ts');
const { setInternal, internal, report, INTERNAL_HEADER, NOT_FOUND_HEADER, isInternal } =
	await import('./internal.ts');
const { safePath } = await import('./links.ts');
const { enqueue, isRenderMessage, siteDids } = await import('./queue.ts');
const { ensureRenderTables } = await import('./schema.ts');

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-08T12:00:00Z');

function memoryKv() {
	const data = new Map<string, { value: ArrayBuffer; metadata: unknown }>();
	return {
		data,
		writes: 0,
		deletes: 0,
		async put(key: string, value: ArrayBuffer, options?: { metadata?: unknown }) {
			this.writes++;
			data.set(key, { value, metadata: options?.metadata });
		},
		async delete(key: string) {
			this.deletes++;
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
const github = { kind: 'external' as const, origin: 'https://api.atmo.tools', method: 'gh' };
const guestbook = { kind: 'backlinks' as const, subject: 'at://x', source: 'y' };

interface Page {
	status?: number;
	html?: string;
	deps?: RecordedDep[];
	links?: string[];
	routes?: string[];
}

/** Each DID's site, by path; `!404` is its not-found page. */
let sites: Record<string, Record<string, Page>> = {};
/** Which DID an actor in `/p/<actor>` resolves to (a DID resolves to itself). */
let actors: Record<string, string> = {};
let renders: string[] = [];
const site = () => sites[DID];
const html = (key: string) => gunzipSync(Buffer.from(kv.data.get(key)!.value)).toString();

/** A stand-in for the app: `/p/<actor>/<path>` with the URL parser's normalisation, as Kit does. */
function install(token = 'test-token') {
	setInternal({
		token,
		render: async (request) => {
			const url = new URL(request.url);
			renders.push(
				`${request.headers.get('x-custom-domain') ?? ''}${url.pathname}${request.headers.get(NOT_FOUND_HEADER) ? ' 404' : ''}`
			);
			const match = /^\/p\/([^/]+)(\/.*)?$/.exec(url.pathname);
			if (!match) return new Response('{"did":null}', { status: 200 });
			const did = match[1].startsWith('did:') ? match[1] : actors[match[1]];
			// As `page.server.ts`: the DID is reported once the actor resolves, before the site loads.
			if (!did) return new Response('no such actor', { status: 404 });
			report(request, { did });
			const pages = sites[did];
			if (!pages) return new Response('no site', { status: 404 });
			const notFound = request.headers.get(NOT_FOUND_HEADER) === '1' && isInternal(request);
			const path = match[2] ?? '/';
			const page = notFound ? pages['!404'] : pages[path];
			if (!page) return new Response('not found', { status: 404 });
			if (page.deps) {
				report(request, {
					did,
					deps: page.deps,
					nextDue: new Date(NOW + 24 * HOUR),
					links: page.links ?? [],
					...(page.routes ? { routes: page.routes } : {})
				});
			}
			return new Response(page.html ?? '', {
				status: notFound ? 404 : (page.status ?? 200),
				headers: {
					'content-type': 'text/html',
					'content-security-policy-report-only': "script-src 'self' 'sha256-abc='"
				}
			});
		}
	});
}

/**
 * D1's limit: at most 100 bound parameters per statement ("too many SQL variables"). SQLite here
 * allows far more, so the wrapper refuses what D1 would.
 */
function d1Limits(inner: D1Database): D1Database {
	const check = (count: number) => {
		if (count > 100) throw new Error('D1_ERROR: too many SQL variables');
	};
	return new Proxy(inner, {
		get(target, key) {
			if (key !== 'prepare') return Reflect.get(target, key);
			return (sql: string) => {
				const statement = target.prepare(sql);
				return new Proxy(statement, {
					get(stmt, name) {
						if (name !== 'bind') return Reflect.get(stmt, name);
						return (...values: unknown[]) => {
							check(values.length);
							return stmt.bind(...values);
						};
					}
				});
			};
		}
	});
}

let db: D1Database;
let kv: ReturnType<typeof memoryKv>;
let clock = NOW;
let sent: unknown[] = [];
const queue = { send: async (body: unknown) => void sent.push(body) };
const run = (options: Parameters<typeof renderSite>[2] = {}) =>
	renderSite(DID, { kv: kv as never, db, queue }, { now: () => clock, ...options });
const row = () =>
	db.prepare('SELECT * FROM render_site WHERE did = ?').bind(DID).first<Record<string, unknown>>();
const keys = () => [...kv.data.keys()].sort();

beforeEach(async () => {
	db = d1Limits(createSqliteDatabase(':memory:') as unknown as D1Database);
	kv = memoryKv();
	clock = NOW;
	renders = [];
	sent = [];
	claimed.handle = 'alice.example.com';
	documentError.error = undefined;
	actors = { 'alice.example.com': DID, 'bob.example.com': BOB };
	install();
	sites = {
		[DID]: {
			'/': {
				html: '<p>home</p>',
				deps: [ok(own('page.atmo.site')), ok(own('page.atmo.page')), ok(github)],
				links: ['/p/alice.example.com/about']
			},
			'/about': { html: '<p>about</p>', deps: [ok(own('page.atmo.page'))] },
			'!404': { html: '<p>404</p>', deps: [ok(own('page.atmo.site'))] }
		},
		[BOB]: {
			'/': { html: '<p>bob</p>', deps: [ok({ kind: 'records', did: BOB, collection: 'x' })] },
			'!404': { html: '<p>bob 404</p>' }
		}
	};
});
afterEach(() => setInternal(undefined));

describe('renderSite', () => {
	it('stores every path gzip’d with its metadata, and the site’s rows', async () => {
		const result = await run();
		expect(result.outcome).toBe('stored');
		expect(keys()).toEqual([
			pageKey(DID, 'c', '!404'),
			pageKey(DID, 'c', '/'),
			pageKey(DID, 'c', '/about')
		]);
		expect(pageKey(DID, 'c', '/')).toBe(`page:${RENDER_VERSION}:${DID}:c:/`);
		expect(html(pageKey(DID, 'c', '/'))).toBe('<p>home</p>');
		expect(html(pageKey(DID, 'c', '!404'))).toBe('<p>404</p>');
		expect(kv.data.get(pageKey(DID, 'c', '/'))!.metadata).toMatchObject({
			did: DID,
			renderedAt: NOW,
			etag: expect.stringMatching(/^[0-9a-f]{64}$/),
			csp: { scripts: ['sha256-abc='], styles: [], reportOnly: true }
		});
		expect(await row()).toMatchObject({
			variants: '["c"]',
			render_version: RENDER_VERSION,
			fail_count: 0,
			failing: null,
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

	it('renders the not-found page with the internal header, not a reserved path', async () => {
		await run();
		expect(renders).toContain('/p/alice.example.com/404 404');
	});

	it('writes nothing to KV when nothing changed, and only the page that changed', async () => {
		await run();
		const writes = kv.writes;
		expect((await run()).outcome).toBe('unchanged');
		expect(kv.writes).toBe(writes);
		site()['/about'] = { ...site()['/about'], html: '<p>about, edited</p>' };
		const result = await run();
		expect(result.outcome).toBe('stored');
		expect(kv.writes).toBe(writes + 1);
		expect(result.pages.filter((page) => page.written).map((page) => page.path)).toEqual([
			'/about'
		]);
	});

	it('stores changed inherited button HTML but skips pages with an unchanged override', async () => {
		const { render } = await import('svelte/server');
		const { default: ButtonView } = await import('../../page/cards/button/ButtonView.svelte');
		const { PAGE_HOST } = await import('../../page/context.ts');
		const { readNode } = await import('../../page/bridge/item.ts');
		const node = {
			id: 'contact',
			kind: 'leaf',
			content: {
				$type: 'page.atmo.content#link',
				title: 'Contact',
				uri: 'mailto:studio@example.org'
			},
			presentation: { $type: 'page.atmo.presentation#button' }
		};
		function draw(button: string, page?: unknown) {
			const settings = readNode(node, {
				did: DID,
				todo: [],
				detectPlatform: () => null,
				platformHex: () => undefined,
				lookThemes: { site: { cardLooks: { button } }, page }
			})!.leaf.item.cardData;
			return render(ButtonView, {
				props: { data: { settings } },
				context: new Map([[PAGE_HOST, {}]])
			}).body;
		}
		for (const button of ['outline', 'minimal']) {
			site()['/'].html = draw(button);
			site()['/about'].html = draw(button, { cardLooks: { button: 'auto' } });
			const result = await run();
			expect(html(pageKey(DID, 'c', '/'))).toContain(`data-action="${button}"`);
			expect(html(pageKey(DID, 'c', '/about'))).toContain('data-action="auto"');
			if (button === 'minimal')
				expect(result.pages.filter((p) => p.written).map((p) => p.path)).toEqual(['/']);
		}
	});

	it('deletes the copy of a path the site no longer has', async () => {
		await run();
		site()['/'].links = [];
		delete site()['/about'];
		await run();
		expect(kv.data.has(pageKey(DID, 'c', '/about'))).toBe(false);
	});

	it('takes a first render even with a failed source', async () => {
		site()['/'].deps = [ok(own('page.atmo.site')), down(github)];
		expect((await run()).outcome).toBe('stored');
		expect(await row()).toMatchObject({ fail_count: 1 });
	});

	it('a DID without a site stores nothing', async () => {
		delete sites[DID];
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

describe('step 5: what the read side needs', () => {
	it('each copy names the base it was rendered under; the not-found copy the site’s routes', async () => {
		site()['/'].routes = ['/', '/about', '/blog/:rkey'];
		await run();
		expect(kv.data.get(pageKey(DID, 'c', '/'))!.metadata).toMatchObject({
			base: '/p/alice.example.com'
		});
		expect(kv.data.get(pageKey(DID, 'c', '/'))!.metadata).not.toHaveProperty('routes');
		expect(kv.data.get(pageKey(DID, 'c', '!404'))!.metadata).toMatchObject({
			base: '/p/alice.example.com',
			routes: ['/', '/about', '/blog/:rkey']
		});
	});

	it('a change of the routes alone rewrites the not-found copy', async () => {
		site()['/'].routes = ['/', '/about'];
		await run();
		site()['/'].routes = ['/', '/about', '/new'];
		const result = await run();
		expect(result.pages.filter((page) => page.written).map((page) => page.path)).toEqual(['!404']);
		expect(kv.data.get(pageKey(DID, 'c', '!404'))!.metadata).toMatchObject({
			routes: ['/', '/about', '/new']
		});
	});

	it('routes too large for KV metadata are left out (the read side then renders misses live)', async () => {
		site()['/'].routes = Array.from({ length: 80 }, (_, i) => `/a-fairly-long-page-path-${i}`);
		await run();
		const metadata = kv.data.get(pageKey(DID, 'c', '!404'))!.metadata as object;
		expect(metadata).not.toHaveProperty('routes');
		expect(JSON.stringify(metadata).length).toBeLessThanOrEqual(1024);
	});

	it('a /p/<did> fallback is stored with that base', async () => {
		actors = {};
		await run();
		expect(kv.data.get(pageKey(DID, 'c', '/'))!.metadata).toMatchObject({ base: `/p/${DID}` });
	});

	it('a render with relative asset URLs is not stored (counts as failed)', async () => {
		await run();
		site()['/about'] = { ...site()['/about'], html: '<link href="../../_app/immutable/x.css">' };
		const result = await run();
		expect(result.pages.find((page) => page.path === '/about')?.kind).toBe('failed');
		expect(html(pageKey(DID, 'c', '/about'))).toBe('<p>about</p>');
	});

	it('the reverse key `did:<did>` names the custom domain variant (when bound to the DID)', async () => {
		const domains = new Map([
			['alice.dev', DID],
			[domainKey(DID), 'alice.dev'],
			['stolen.dev', BOB],
			[domainKey(BOB), 'stolen.dev']
		]);
		const platform = {
			env: { CUSTOM_DOMAINS: { get: async (key: string) => domains.get(key) ?? null } }
		} as unknown as App.Platform;
		expect(await variantsOf(DID, { platform })).toEqual(['c', 'h:alice.dev']);
		// A reverse key that points at a domain bound to someone else counts for nothing.
		domains.set(domainKey(DID), 'stolen.dev');
		expect(await variantsOf(DID, { platform })).toEqual(['c']);
	});
});

describe('custom domains: reverse key and enqueue', () => {
	const store = () => {
		const data = new Map<string, string>();
		return {
			data,
			get: async (key: string) => data.get(key) ?? null,
			put: async (key: string, value: string) => void data.set(key, value),
			delete: async (key: string) => void data.delete(key)
		};
	};

	it('activation writes `did:<did>` and enqueues the site with the domain', async () => {
		const kv = store();
		await domainActivated(kv as never, DID, 'alice.dev', queue as never);
		expect(kv.data.get(`did:${DID}`)).toBe('alice.dev');
		expect(sent).toEqual([{ did: DID, reason: 'domain', customDomains: ['alice.dev'] }]);
	});

	it('removal deletes it (only when it names that domain) and enqueues the site', async () => {
		const kv = store();
		kv.data.set(`did:${DID}`, 'other.dev');
		await domainRemoved(kv as never, DID, 'alice.dev', queue as never);
		expect(kv.data.get(`did:${DID}`)).toBe('other.dev');
		kv.data.set(`did:${DID}`, 'alice.dev');
		await domainRemoved(kv as never, DID, 'alice.dev', queue as never);
		expect(kv.data.has(`did:${DID}`)).toBe(false);
		expect(sent).toEqual([
			{ did: DID, reason: 'domain' },
			{ did: DID, reason: 'domain' }
		]);
	});

	it('a queue failure does not fail the domain change', async () => {
		const kv = store();
		const failing = { send: async () => Promise.reject(new Error('queue down')) };
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		await domainActivated(kv as never, DID, 'alice.dev', failing as never);
		expect(kv.data.get(`did:${DID}`)).toBe('alice.dev');
		error.mockRestore();
	});
});

describe('B1: only this DID’s site is stored under its keys', () => {
	it('a claimed handle that leads to another account: rendered as /p/<did> instead', async () => {
		claimed.handle = 'bob.example.com';
		const result = await run();
		expect(result.outcome).toBe('stored');
		expect(renders[0]).toBe('/p/bob.example.com');
		expect(renders).toContain(`/p/${DID}`);
		expect(html(pageKey(DID, 'c', '/'))).toBe('<p>home</p>');
		// Nothing of bob's site, and none of its dependencies.
		for (const key of keys()) expect(html(key)).not.toContain('bob');
		const deps = await db.prepare('SELECT DISTINCT did FROM render_dep').all();
		expect(deps.results).toEqual([{ did: DID }]);
	});

	it('a claimed handle whose resolution fails (500): /p/<did>', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		setInternal({
			token: 'test-token',
			render: async (request) => {
				if (new URL(request.url).pathname.startsWith('/p/alice.example.com'))
					return new Response('handle resolution failed', { status: 500 });
				report(request, { did: DID, deps: [], nextDue: new Date(NOW), links: [] });
				return new Response('<p>home</p>', { headers: { 'content-type': 'text/html' } });
			}
		});
		const result = await run();
		expect(result.outcome).toBe('stored');
		expect(kv.data.get(pageKey(DID, 'c', '/'))!.metadata).toMatchObject({ base: `/p/${DID}` });
		error.mockRestore();
	});

	it('a claimed handle that does not resolve: /p/<did>', async () => {
		claimed.handle = 'nobody.example.com';
		expect((await run()).outcome).toBe('stored');
		expect(html(pageKey(DID, 'c', '/'))).toBe('<p>home</p>');
	});

	it('a render that reports another DID, or none, is not stored', async () => {
		claimed.handle = undefined;
		site()['/'].links = [`/p/${DID}/about`];
		// `/about` now shows bob's site (as a path that leaves the site would).
		site()['/about'] = sites[BOB]['/'];
		const realRender = install;
		realRender();
		const inner = (globalThis as { __atmoInternal?: { render: (r: Request) => Promise<Response> } })
			.__atmoInternal!;
		const render = inner.render;
		inner.render = async (request) => {
			if (new URL(request.url).pathname.endsWith('/about')) {
				report(request, { did: BOB, deps: [ok(own('page.atmo.page'))], links: [] });
				return new Response('<p>bob</p>', { status: 200 });
			}
			return render(request);
		};
		const result = await run();
		expect(result.pages.find((page) => page.path === '/about')).toMatchObject({
			kind: 'foreign',
			written: false
		});
		expect(kv.data.has(pageKey(DID, 'c', '/about'))).toBe(false);
	});

	it('links with dot segments, encoded dots or backslashes are never rendered', async () => {
		site()['/'].links = [
			'/p/alice.example.com/../bob.example.com',
			'/p/alice.example.com/%2e%2e/%2e%2e/api/session',
			'/p/alice.example.com/%2E%2E/x',
			'/p/alice.example.com/./about',
			'/p/alice.example.com/a\\..\\b',
			'/p/alice.example.com/a%2fb',
			'/p/alice.example.com/about'
		];
		await run();
		expect(renders.filter((entry) => entry !== '/p/alice.example.com/404 404')).toEqual([
			'/p/alice.example.com',
			'/p/alice.example.com/about'
		]);
		expect(keys()).toEqual([
			pageKey(DID, 'c', '!404'),
			pageKey(DID, 'c', '/'),
			pageKey(DID, 'c', '/about')
		]);
	});

	it('safePath', () => {
		expect(safePath('/p/a/blog/3k?x=1#y')).toBe('/p/a/blog/3k');
		for (const bad of [
			'/p/a/../b',
			'/p/a/./b',
			'/p/a/%2e%2e/b',
			'/p/a/.%2E/b',
			'/p/a/%2e/b',
			'/p/a\\b',
			'/p/a/%5c',
			'/p/a/%2F',
			'//evil.example',
			'https://evil.example/',
			'/p/a/%zz'
		]) {
			expect(safePath(bad), bad).toBeUndefined();
		}
	});
});

describe('F1: a failed page keeps its stored copy', () => {
	it('a 5xx on another page or the not-found page: copy kept, retried soon', async () => {
		await run();
		site()['/about'] = { status: 500, html: 'boom' };
		site()['!404'] = { status: 503, html: 'boom' } as Page;
		const result = await run();
		expect(result.writes.kvDeletes).toBe(0);
		expect(html(pageKey(DID, 'c', '/about'))).toBe('<p>about</p>');
		expect(kv.data.has(pageKey(DID, 'c', '!404'))).toBe(true);
		expect(await row()).toMatchObject({ fail_count: 1, next_due: NOW + 15 * 60_000 });
		expect(
			JSON.parse(String((await row())!.paths))
				.map((entry: { path: string }) => entry.path)
				.sort()
		).toEqual(['!404', '/', '/about']);
	});

	it('a renderer that throws counts as failed, not as gone', async () => {
		await run();
		const inner = (globalThis as { __atmoInternal?: { render: (r: Request) => Promise<Response> } })
			.__atmoInternal!;
		const render = inner.render;
		inner.render = async (request) => {
			if (new URL(request.url).pathname.endsWith('/about')) throw new Error('subrequest limit');
			return render(request);
		};
		await run();
		expect(html(pageKey(DID, 'c', '/about'))).toBe('<p>about</p>');
	});
});

describe('F2: a paths message renders only those and keeps the rest', () => {
	it('other paths, the home page and the not-found page stay', async () => {
		site()['/'].links = ['/p/alice.example.com/about', '/p/alice.example.com/blog'];
		site()['/blog'] = { html: '<p>blog</p>', deps: [ok(own('page.atmo.page'))] };
		await run();
		site()['/blog'] = { html: '<p>blog, edited</p>', deps: [ok(own('page.atmo.page'))] };
		renders = [];
		const result = await run({ paths: ['/blog'] });
		expect(renders).toEqual(['/p/alice.example.com/blog']);
		expect(result.writes.kvDeletes).toBe(0);
		expect(keys()).toEqual([
			pageKey(DID, 'c', '!404'),
			pageKey(DID, 'c', '/'),
			pageKey(DID, 'c', '/about'),
			pageKey(DID, 'c', '/blog')
		]);
		expect(html(pageKey(DID, 'c', '/blog'))).toBe('<p>blog, edited</p>');
		// The site's dependencies are kept, not replaced by the one page's.
		const deps = await db.prepare('SELECT collection FROM render_dep ORDER BY collection').all();
		expect(deps.results).toEqual([
			{ collection: 'page.atmo.page' },
			{ collection: 'page.atmo.site' }
		]);
	});
});

describe('F3: §9 counts the time per dependency', () => {
	it('keeps the old copy when a source that answered before fails now', async () => {
		await run();
		site()['/'] = { ...site()['/'], html: '<p>home without github</p>' };
		site()['/'].deps = [ok(own('page.atmo.site')), ok(own('page.atmo.page')), down(github)];
		expect((await run()).outcome).toBe('kept');
		expect(await row()).toMatchObject({ fail_count: 1, next_due: NOW + 15 * 60_000 });
		clock += 15 * 60_000;
		await run();
		expect(await row()).toMatchObject({ fail_count: 2, next_due: clock + 30 * 60_000 });
		// After a day of failures the new render is taken.
		clock = NOW + 25 * HOUR;
		expect((await run()).outcome).toBe('stored');
		expect(html(pageKey(DID, 'c', '/'))).toBe('<p>home without github</p>');
	});

	it('a source failing for days does not let another one’s new failure through', async () => {
		site()['/'].deps = [ok(own('page.atmo.site')), down(github), ok(guestbook)];
		await run(); // stored with GitHub down
		clock = NOW + 30 * HOUR;
		site()['/'] = { ...site()['/'], html: '<p>no guestbook</p>' };
		site()['/'].deps = [ok(own('page.atmo.site')), down(github), down(guestbook)];
		const result = await run();
		expect(result.outcome).toBe('kept');
		expect(result.reason).toContain('b at://x y');
		const failing = JSON.parse(String((await row())!.failing));
		expect(Object.values(failing).sort()).toEqual([NOW, NOW + 30 * HOUR]);
		// A day after the guestbook went down, it is taken.
		clock = NOW + 55 * HOUR;
		expect((await run()).outcome).toBe('stored');
	});

	it('keeps the old copy whenever the site’s own records cannot be read', async () => {
		await run();
		site()['/'].deps = [down(own('page.atmo.site')), ok(own('page.atmo.page'))];
		clock = NOW + 48 * HOUR;
		expect((await run()).outcome).toBe('kept');
	});
});

describe('F4: the home page gone', () => {
	it('a 5xx or a 404 keeps every copy for a day, then deletes all of them', async () => {
		await run();
		const before = keys();
		site()['/'] = { status: 500, html: 'boom' };
		expect((await run()).outcome).toBe('kept');
		expect(keys()).toEqual(before);
		delete sites[DID];
		clock = NOW + HOUR;
		expect((await run()).outcome).toBe('kept');
		expect(keys()).toEqual(before);
		clock = NOW + 25 * HOUR;
		expect((await run()).outcome).toBe('gone');
		expect(keys()).toEqual([]);
		expect(await row()).toMatchObject({ status: 'gone', paths: '[]' });
		expect((await db.prepare('SELECT COUNT(*) AS n FROM render_dep').first())!.n).toBe(0);
	});

	it('a home page back within the day clears the failure', async () => {
		await run();
		const home = site()['/'];
		delete site()['/'];
		await run();
		site()['/'] = home;
		clock = NOW + 2 * HOUR;
		expect((await run()).outcome).toBe('unchanged');
		expect(await row()).toMatchObject({ failing: null, fail_count: 0 });
	});
});

describe('a deleted identity', () => {
	it('no DID document (404): every key deleted, gone, no render', async () => {
		await run();
		expect(keys().length).toBeGreaterThan(0);
		renders = [];
		documentError.error = Object.assign(new Error('No DID document'), { notFound: true });
		expect(await run()).toMatchObject({ outcome: 'gone', reason: 'no DID document' });
		expect(keys()).toEqual([]);
		expect(renders).toEqual([]);
		expect(await row()).toMatchObject({ status: 'gone', paths: '[]' });
		// Gone sites are skipped until a trigger revives them.
		expect((await run()).outcome).toBe('skipped');
	});

	it('B1: an account gone while a render runs: the render deletes what it wrote', async () => {
		await run();
		// The cron marks the site gone while the next render is under way (after its status check).
		const original = internal()!.render;
		let raced = false;
		setInternal({
			token: 'test-token',
			render: async (request) => {
				if (!raced) {
					raced = true;
					await markGone(kv as never, db, DID);
					expect(keys()).toEqual([]);
				}
				return original(request);
			}
		});
		site()['/'].html = '<p>changed</p>';
		const result = await run();
		expect(result).toMatchObject({ outcome: 'gone', reason: 'gone during render' });
		expect(keys()).toEqual([]);
		expect(await row()).toMatchObject({ status: 'gone', paths: '[]' });
	});

	it('R1: a render that finishes while markGone deletes keys leaves no orphan key', async () => {
		await run();
		expect(keys().length).toBeGreaterThan(0);
		// Every page changes, so the render writes each key again.
		site()['/'].html = '<p>new home</p>';
		site()['/about'].html = '<p>new about</p>';
		site()['!404'].html = '<p>new 404</p>';
		const gate = () => {
			let open!: () => void;
			const promise = new Promise<void>((resolve) => (open = resolve));
			return { promise, open };
		};
		// 1. The render starts (past its status check) and waits in its first page.
		const renderStarted = gate();
		const renderGo = gate();
		const original = internal()!.render;
		let first = true;
		setInternal({
			token: 'test-token',
			render: async (request) => {
				if (first) {
					first = false;
					renderStarted.open();
					await renderGo.promise;
				}
				return original(request);
			}
		});
		const rendering = run();
		await renderStarted.promise;
		// 2. markGone starts and pauses after its first key delete.
		const gonePaused = gate();
		const goneGo = gate();
		const realDelete = kv.delete.bind(kv);
		let deletes = 0;
		kv.delete = async (key: string) => {
			await realDelete(key);
			if (++deletes === 1) {
				gonePaused.open();
				await goneGo.promise;
			}
		};
		const going = markGone(kv as never, db, DID);
		await gonePaused.promise;
		// 3. The render finishes all its writes inside that pause, then markGone goes on.
		renderGo.open();
		const rendered = await rendering;
		goneGo.open();
		await going;
		expect(rendered.outcome).toBe('gone');
		expect(keys()).toEqual([]);
		expect(await row()).toMatchObject({ status: 'gone', paths: '[]' });
	});

	it('B1: markGone after the render finished also leaves no keys', async () => {
		await run();
		await markGone(kv as never, db, DID);
		expect(keys()).toEqual([]);
		expect((await run()).outcome).toBe('skipped');
		expect(keys()).toEqual([]);
	});

	it('a did:web whose host answers 404 is not gone at once', async () => {
		documentError.error = Object.assign(new Error('No DID document'), { notFound: true });
		const web = 'did:web:alice.example.com';
		sites[web] = sites[DID];
		const result = await renderSite(web, { kv: kv as never, db, queue }, { now: () => clock });
		expect(result.outcome).toBe('stored');
	});

	it('a failed lookup (network) renders as /p/<did>', async () => {
		documentError.error = new Error('timeout');
		expect((await run()).outcome).toBe('stored');
	});
});

describe('large sites: split across messages', () => {
	it(`at most ${RENDERS_PER_MESSAGE} renders per message; the rest follow`, async () => {
		const many = Array.from({ length: 30 }, (_, i) => `/p/alice.example.com/item-${i}`);
		site()['/'].links = many;
		for (let i = 0; i < 30; i++) {
			site()[`/item-${i}`] = { html: `<p>${i}</p>`, deps: [ok(own('page.atmo.page'))] };
		}
		const first = await run();
		expect(first.pages.length).toBeLessThanOrEqual(RENDERS_PER_MESSAGE);
		expect(first.continued).toBeGreaterThan(0);
		expect(sent).toHaveLength(1);
		// Follow the messages as the queue would.
		for (let guard = 0; sent.length && guard < 10; guard++) {
			const message = sent.shift() as { paths: string[] };
			const next = await run({ paths: message.paths });
			expect(next.pages.length).toBeLessThanOrEqual(RENDERS_PER_MESSAGE);
		}
		expect(sent).toEqual([]);
		expect(keys()).toHaveLength(32);
		// A full render again: the stored items are kept until their turn comes.
		await run();
		expect(keys()).toHaveLength(32);
	});
});

describe('N1: partial renders and a handle that leads elsewhere', () => {
	it('a continue message falls back to /p/<did> and never deletes on a foreign render', async () => {
		claimed.handle = 'bob.example.com';
		const many = Array.from({ length: 14 }, (_, i) => `/p/${DID}/item-${i}`);
		site()['/'].links = many;
		for (let i = 0; i < 14; i++) {
			site()[`/item-${i}`] = { html: `<p>${i}</p>`, deps: [ok(own('page.atmo.page'))] };
		}
		await run();
		expect(sent).toHaveLength(1);
		const message = sent.shift() as { paths: string[] };
		const next = await run({ paths: message.paths });
		expect(next.pages.every((page) => page.kind === 'page')).toBe(true);
		for (let guard = 0; sent.length && guard < 5; guard++) {
			await run({ paths: (sent.shift() as { paths: string[] }).paths });
		}
		expect(keys()).toHaveLength(16);
		for (const key of keys()) expect(html(key)).not.toContain('bob');
	});

	it('a partial render that comes out foreign keeps the stored copy', async () => {
		await run();
		const inner = (globalThis as { __atmoInternal?: { render: (r: Request) => Promise<Response> } })
			.__atmoInternal!;
		inner.render = async (request) => {
			report(request, { did: BOB });
			return new Response('<p>bob</p>', { status: 200 });
		};
		const result = await run({ paths: ['/about'] });
		expect(result.writes.kvDeletes).toBe(0);
		expect(html(pageKey(DID, 'c', '/about'))).toBe('<p>about</p>');
	});

	it('a partial render deletes a page that is really gone (404 of this site)', async () => {
		await run();
		delete site()['/about'];
		await run({ paths: ['/about'] });
		expect(kv.data.has(pageKey(DID, 'c', '/about'))).toBe(false);
	});
});

describe('D1’s 100 parameters per statement', () => {
	it('enqueues 500 sites', async () => {
		const dids = Array.from({ length: 500 }, (_, i) => `did:plc:${String(i).padStart(24, '0')}`);
		const batches: number[] = [];
		const q = {
			sendBatch: async (messages: unknown[]) => void batches.push(messages.length)
		};
		expect(await enqueue(db, q, dids, 'batch', { now: NOW })).toBe(500);
		expect(Math.max(...batches)).toBeLessThanOrEqual(100);
		expect(batches.reduce((a, b) => a + b, 0)).toBe(500);
		const count = await db.prepare('SELECT COUNT(*) AS n FROM render_site').first<{ n: number }>();
		expect(count!.n).toBe(500);
		// All of them are queued now: none is sent again.
		expect(await enqueue(db, q, dids, 'batch', { now: NOW + 1000 })).toBe(0);
	});

	it('stores a site with hundreds of record dependencies', async () => {
		site()['/'].deps = [
			ok(own('page.atmo.site')),
			...Array.from({ length: 300 }, (_, i) =>
				ok({
					kind: 'records' as const,
					did: `did:plc:${i}`,
					collection: 'app.bsky.actor.profile',
					rkey: 'self'
				})
			)
		];
		expect((await run()).outcome).toBe('stored');
		const count = await db.prepare('SELECT COUNT(*) AS n FROM render_dep').first<{ n: number }>();
		expect(count!.n).toBe(302);
		// A partial render adds rows the same way.
		await run({ paths: ['/about'] });
		expect(
			(await db.prepare('SELECT COUNT(*) AS n FROM render_dep').first<{ n: number }>())!.n
		).toBe(302);
	});
});

describe('queue', () => {
	it('enqueues each site once until it was rendered', async () => {
		const batch: unknown[] = [];
		const q = { sendBatch: async (messages: { body: unknown }[]) => void batch.push(...messages) };
		expect(await enqueue(db, q, [DID], 'batch', { now: NOW })).toBe(1);
		expect(await enqueue(db, q, [DID], 'batch', { now: NOW + 1000 })).toBe(0);
		expect(batch).toEqual([{ body: { did: DID, reason: 'batch' } }]);
		expect((await run()).outcome).toBe('stored');
		expect(await row()).toMatchObject({ queued_at: null });
		expect(await enqueue(db, q, [DID], 'batch', { now: NOW + 2000 })).toBe(1);
	});

	it('checks messages', () => {
		expect(isRenderMessage({ did: DID, reason: 'batch' })).toBe(true);
		expect(isRenderMessage({ did: DID, reason: 'continue', paths: ['/a'] })).toBe(true);
		expect(isRenderMessage({ did: DID, reason: 'other' })).toBe(false);
		expect(isRenderMessage({ did: 'alice.example.com', reason: 'batch' })).toBe(false);
		expect(isRenderMessage({ did: DID, reason: 'batch', paths: [1] })).toBe(false);
	});

	it('lists the DIDs with site records', async () => {
		for (const table of ['records_card', 'records_page', 'records_atmoSite']) {
			await db.prepare(`CREATE TABLE ${table} (did TEXT)`).run();
		}
		await db.prepare("INSERT INTO records_card VALUES ('did:plc:b'), ('did:plc:a')").run();
		await db.prepare("INSERT INTO records_atmoSite VALUES ('did:plc:c'), ('did:plc:a')").run();
		expect(await siteDids(db)).toEqual(['did:plc:a', 'did:plc:b', 'did:plc:c']);
		expect(await siteDids(db, { after: 'did:plc:a', limit: 1 })).toEqual(['did:plc:b']);
	});
});
