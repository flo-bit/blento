/**
 * The page store's read side (serve.ts): which key a request reads, what bypasses the store,
 * bans, 304s, the not-found copy and the fallback to a live render.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import type { RequestEvent } from '@sveltejs/kit';
import type { D1Database } from '@cloudflare/workers-types';
import { createSqliteDatabase } from '@atmo-dev/contrail/sqlite';

vi.mock('$app/env', () => ({ dev: false, building: false }));
vi.mock('$app/env/private', () => ({ THEME_PREVIEW: '' }));
vi.mock('$app/env/public', async (original) => ({
	...(await original<Record<string, unknown>>()),
	PUBLIC_SUBDOMAINS: 'true',
	PUBLIC_SUBDOMAIN_ROOT: 'atmo.page',
	PUBLIC_DOMAIN: 'https://atmo.page'
}));
/** The handle the DID document claims now. */
const claimedNow = vi.hoisted(() => ({ handle: undefined as string | undefined }));
vi.mock('#lib/atproto/did-documents.ts', () => ({
	getDidDocument: async () => ({}),
	claimedHandle: () => claimedNow.handle
}));
const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const BLOCKED = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
vi.mock('#lib/helpers/moderation.ts', () => ({ isDidBlocked: (did: string) => did === BLOCKED }));
/** Who each address resolves to, as `getActor` would. */
const actors = vi.hoisted(() => new Map<string, string>());
vi.mock('#lib/helpers/actor.ts', () => ({
	getActor: async ({ request, paramActor }: { request: Request; paramActor?: string }) => {
		const host = new URL(request.url).hostname;
		const key = paramActor ?? request.headers.get('x-custom-domain')?.toLowerCase() ?? host;
		const did = key.startsWith('did:') ? key : actors.get(key);
		return did === BLOCKED ? undefined : did;
	}
}));

const {
	fromStore,
	lookup,
	unknownPath,
	missMessage,
	notModified,
	resetServeState,
	STORE_HEADER,
	READ_TIMEOUT_MS
} = await import('./serve.ts');
const { pageKey, gzip, RELATIVE_ASSETS, RENDER_VERSION } = await import('./render.ts');
const { setInternal, INTERNAL_HEADER } = await import('./internal.ts');
const { archiveKey, serveArchived, contentType, KIT_PATHS } = await import('./asset-archive.ts');

const SITE_ROUTE = '/[[actor=actor]]/(pages)';
const PATH_ROUTE = '/[...path]';
const P_ROUTE = '/p/[actor=actor]/[...path]';

function event(
	url: string,
	{
		route = P_ROUTE,
		params = {},
		headers = {},
		method = 'GET',
		...rest
	}: {
		route?: string;
		params?: Record<string, string>;
		headers?: Record<string, string>;
		method?: string;
		[key: string]: unknown;
	} = {}
) {
	const request = new Request(url, { method, headers: { accept: 'text/html', ...headers } });
	return {
		request,
		url: new URL(url),
		route: { id: route },
		params,
		locals: { did: null },
		isDataRequest: false,
		isSubRequest: false,
		isRemoteRequest: false,
		...rest
	} as unknown as RequestEvent;
}

/** `/p/<actor>/<path>` with Kit's params. */
const canonical = (actor: string, path = '', options: Parameters<typeof event>[1] = {}) =>
	event(`https://atmo.page/p/${actor}${path}`, {
		route: P_ROUTE,
		params: { actor, path: path.slice(1) },
		...options
	});

function memoryKv() {
	const data = new Map<string, { value: ArrayBuffer; metadata: unknown }>();
	const reads: string[] = [];
	return {
		data,
		reads,
		async getWithMetadata(key: string) {
			reads.push(key);
			const found = data.get(key);
			if (!found) return { value: null, metadata: null };
			return { value: new Response(found.value).body, metadata: found.metadata };
		}
	};
}

let kv: ReturnType<typeof memoryKv>;
let sent: unknown[];
let waits: Promise<unknown>[];
let indexHas: Set<string>;
const platform = (env: Record<string, unknown> = {}) =>
	({
		env: {
			PAGE_STORE: '1',
			PAGES: kv,
			RENDER_QUEUE: {
				send: async (body: unknown) => sent.push(body),
				sendBatch: async (list: { body: unknown }[]) => sent.push(...list.map((m) => m.body))
			},
			DB: {
				prepare: () => ({
					bind: (did: string) => ({ first: async () => (indexHas.has(did) ? { 1: 1 } : null) })
				})
			},
			RENDER_DB: undefined,
			...env
		},
		ctx: { waitUntil: (promise: Promise<unknown>) => waits.push(promise) }
	}) as unknown as App.Platform;

const meta = (extra: Record<string, unknown> = {}) => ({
	did: DID,
	renderedAt: 1,
	etag: 'abc123',
	csp: { scripts: ['sha256-page='], styles: [], reportOnly: true },
	pageview: `${DID} alice.example.com self`,
	base: '/p/alice.example.com',
	...extra
});

async function put(key: string, html: string, metadata: Record<string, unknown>) {
	kv.data.set(key, { value: await gzip(html), metadata });
}

async function body(response: Response) {
	expect(response.headers.get('content-encoding')).toBe('gzip');
	return gunzipSync(Buffer.from(await response.arrayBuffer())).toString();
}

beforeEach(() => {
	kv = memoryKv();
	sent = [];
	waits = [];
	indexHas = new Set([DID]);
	actors.clear();
	actors.set('alice.example.com', DID);
	actors.set('alice.atmo.page', DID);
	actors.set('alice.dev', DID);
	actors.set('banned.example.com', BLOCKED);
	claimedNow.handle = undefined;
	setInternal(undefined);
	resetServeState();
});

describe('key per host, path and variant', () => {
	it.each([
		['/p/<handle>', canonical('alice.example.com'), 'c', '/', '/p/alice.example.com'],
		[
			'/p/<handle>/blog',
			canonical('alice.example.com', '/blog'),
			'c',
			'/blog',
			'/p/alice.example.com'
		],
		[
			'item page',
			canonical('alice.example.com', '/blog/3kabc'),
			'c',
			'/blog/3kabc',
			'/p/alice.example.com'
		],
		['/p/<did>', canonical(DID), 'c', '/', `/p/${DID}`],
		[
			'subdomain root',
			event('https://alice.atmo.page/', { route: SITE_ROUTE }),
			'h:alice.atmo.page',
			'/',
			''
		],
		[
			'subdomain path (first segment)',
			event('https://alice.atmo.page/blog', { route: SITE_ROUTE, params: { actor: 'blog' } }),
			'h:alice.atmo.page',
			'/blog',
			''
		],
		[
			'subdomain deep path',
			event('https://alice.atmo.page/blog/3kabc', { route: PATH_ROUTE }),
			'h:alice.atmo.page',
			'/blog/3kabc',
			''
		],
		[
			'custom domain root',
			event('https://atmo.page/', {
				route: SITE_ROUTE,
				headers: { 'X-Custom-Domain': 'Alice.dev' }
			}),
			'h:alice.dev',
			'/',
			''
		],
		[
			'custom domain path',
			event('https://atmo.page/about/me', {
				route: PATH_ROUTE,
				headers: { 'X-Custom-Domain': 'alice.dev' }
			}),
			'h:alice.dev',
			'/about/me',
			''
		]
	])('%s', async (_name, request, variant, path, base) => {
		const found = lookup(request);
		expect(found).toMatchObject({ state: 'target', target: { variant, path, base } });
		await fromStore(request, platform());
		expect(kv.reads[0]).toBe(pageKey(DID, variant, path));
		expect(kv.reads[0]).toBe(`page:${RENDER_VERSION}:${DID}:${variant}:${path}`);
	});

	it('the query string is not part of the key', async () => {
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta());
		const result = await fromStore(canonical('alice.example.com', '?x=1&utm=2'), platform());
		expect(result?.state).toBe('hit');
	});
});

describe('bypass rules', () => {
	it.each([
		['the homepage', event('https://atmo.page/', { route: SITE_ROUTE })],
		[
			'a /<handle> redirect',
			event('https://atmo.page/alice.example.com', {
				route: SITE_ROUTE,
				params: { actor: 'alice.example.com' }
			})
		],
		['a POST', canonical('alice.example.com', '', { method: 'POST' })],
		['a data request', canonical('alice.example.com', '', { isDataRequest: true })],
		[
			'a remote-function or sub-request',
			canonical('alice.example.com', '', { isSubRequest: true })
		],
		[
			'a remote-function GET with a pathname header',
			canonical('alice.example.com', '', {
				isRemoteRequest: true,
				headers: { 'x-sveltekit-pathname': '/p/alice.example.com' }
			})
		],
		['a session being restored', canonical('alice.example.com', '', { locals: { did: DID } })],
		['og-render', canonical('alice.example.com', '?og-render=lease')],
		['authorization', canonical('alice.example.com', '', { headers: { authorization: 'x' } })],
		['range', canonical('alice.example.com', '', { headers: { range: 'bytes=0-1' } })],
		[
			'a JSON accept',
			canonical('alice.example.com', '', { headers: { accept: 'application/json' } })
		],
		[
			'a /p/ path on a site host',
			event('https://alice.atmo.page/p/x', { route: P_ROUTE, params: { actor: 'x', path: '' } })
		],
		['an invalid subdomain', event('https://www.atmo.page/', { route: SITE_ROUTE })],
		['an encoded dot segment', canonical('alice.example.com', '/%2e%2e/bob')],
		['a trailing slash', canonical('alice.example.com', '/blog/')]
	])('%s', async (_name, request) => {
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta());
		const result = await fromStore(request, platform());
		expect(result?.state).toBe('bypass');
		expect(result?.response).toBeUndefined();
	});

	it.each([
		['the editor', '/[[actor=actor]]/(pages)/edit'],
		['an API route', '/api/session'],
		['sign-in', '/(auth)/login'],
		['an event page', '/[[actor=actor]]/event/r/[rkey]']
	])('%s is not a site page: no lookup at all', async (_name, route) => {
		const result = await fromStore(event('https://atmo.page/x', { route }), platform());
		expect(result).toBeUndefined();
		expect(kv.reads).toEqual([]);
	});

	it("the store's own renders", async () => {
		setInternal({ token: 't', render: async () => new Response() });
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta());
		const result = await fromStore(
			canonical('alice.example.com', '', { headers: { [INTERNAL_HEADER]: 't' } }),
			platform()
		);
		expect(result?.state).toBe('bypass');
	});

	it('off unless PAGE_STORE=1', async () => {
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta());
		for (const value of [undefined, '', '0', 'true']) {
			expect(await fromStore(canonical('alice.example.com'), platform({ PAGE_STORE: value }))).toBe(
				undefined
			);
		}
		expect(kv.reads).toEqual([]);
	});
});

describe('bans', () => {
	it('a blocked DID is never served, even with a copy under its key', async () => {
		await put(pageKey(BLOCKED, 'c', '/'), '<p>bad</p>', meta({ did: BLOCKED }));
		const result = await fromStore(canonical(BLOCKED), platform());
		expect(result?.state).toBe('bypass');
		expect(kv.reads).toEqual([]);
	});

	it('a blocked handle is never served', async () => {
		const result = await fromStore(canonical('banned.example.com'), platform());
		expect(result).toMatchObject({ state: 'bypass', reason: 'no site' });
	});

	it("the copy's own metadata.did is checked: a blocked DID inside is not served", async () => {
		await put(pageKey(DID, 'c', '/'), '<p>x</p>', meta({ did: BLOCKED }));
		const result = await fromStore(canonical('alice.example.com'), platform());
		expect(result?.response).toBeUndefined();
		expect(result?.state).toBe('bypass');
	});

	it("a copy of another DID under this DID's key is not served", async () => {
		await put(
			pageKey(DID, 'c', '/'),
			'<p>x</p>',
			meta({ did: 'did:plc:cccccccccccccccccccccccc' })
		);
		const result = await fromStore(canonical('alice.example.com'), platform());
		expect(result).toMatchObject({ state: 'bypass', reason: 'foreign copy' });
	});
});

describe('a hit', () => {
	it('the stored bytes, gzip, with the headers of a live render', async () => {
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta());
		const result = await fromStore(canonical('alice.example.com'), platform());
		const response = result!.response!;
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('text/html');
		expect(response.headers.get('cache-control')).toBe(
			'public, s-maxage=60, stale-while-revalidate=600'
		);
		expect(response.headers.get('x-sveltekit-page')).toBe('true');
		expect(response.headers.get('vary')).toBe('Accept-Encoding');
		expect(response.headers.get('etag')).toBe('"abc123"');
		expect(response.headers.get(STORE_HEADER)).toBe('hit');
		expect(response.headers.get('x-atmo-pageview')).toBe(`${DID} alice.example.com self`);
		const csp = response.headers.get('content-security-policy-report-only')!;
		expect(csp).toContain("'sha256-page='");
		expect(csp).toContain('report-uri /api/csp-report');
		expect(response.headers.has('content-security-policy')).toBe(false);
		expect(await body(response)).toBe('<p>home</p>');
	});

	it('an enforced policy goes in the enforcing header', async () => {
		await put(
			pageKey(DID, 'c', '/'),
			'<p>home</p>',
			meta({ csp: { scripts: ['sha256-x='], styles: [] } })
		);
		const response = (await fromStore(canonical('alice.example.com'), platform()))!.response!;
		expect(response.headers.get('content-security-policy')).toContain("'sha256-x='");
		expect(response.headers.has('content-security-policy-report-only')).toBe(false);
	});

	it('a copy rendered under another base (another spelling of the handle) is not served', async () => {
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta({ base: '/p/alice.example.com' }));
		const result = await fromStore(canonical(DID), platform());
		expect(result).toMatchObject({ state: 'bypass', reason: 'base' });
	});

	it('a host variant is served on that host', async () => {
		await put(pageKey(DID, 'h:alice.atmo.page', '/'), '<p>sub</p>', meta({ base: '' }));
		const response = (await fromStore(
			event('https://alice.atmo.page/', { route: SITE_ROUTE }),
			platform()
		))!.response!;
		expect(await body(response)).toBe('<p>sub</p>');
	});

	it('HEAD: headers, no body', async () => {
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta());
		const response = (await fromStore(
			canonical('alice.example.com', '', { method: 'HEAD' }),
			platform()
		))!.response!;
		expect(response.status).toBe(200);
		expect(response.body).toBeNull();
		expect(response.headers.get('etag')).toBe('"abc123"');
	});
});

describe('304', () => {
	it('If-None-Match with the stored ETag gives a 304 without a body', async () => {
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta());
		for (const value of ['"abc123"', 'W/"abc123"', '"x", "abc123"', '*']) {
			const response = (await fromStore(
				canonical('alice.example.com', '', { headers: { 'if-none-match': value } }),
				platform()
			))!.response!;
			expect(response.status).toBe(304);
			expect(response.body).toBeNull();
			expect(response.headers.get('etag')).toBe('"abc123"');
			expect(response.headers.get('cache-control')).toContain('s-maxage=60');
		}
	});

	it('another ETag gets the page', async () => {
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta());
		const response = (await fromStore(
			canonical('alice.example.com', '', { headers: { 'if-none-match': '"old"' } }),
			platform()
		))!.response!;
		expect(response.status).toBe(200);
	});

	it('notModified', () => {
		const request = (value?: string) =>
			new Request('https://x/', { headers: value ? { 'if-none-match': value } : {} });
		expect(notModified(request(), '"a"')).toBe(false);
		expect(notModified(request('"b"'), '"a"')).toBe(false);
		expect(notModified(request('W/"a"'), '"a"')).toBe(true);
	});
});

describe('the not-found page', () => {
	const routes = ['/', '/about', '/blog', '/blog/:rkey'];

	it('a path that is no page of a known site: the stored !404, status 404', async () => {
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta());
		await put(pageKey(DID, 'c', '!404'), '<p>nope</p>', meta({ routes }));
		for (const path of ['/nope', '/a/b/c', '/about/x', '/blog/1/2']) {
			const result = await fromStore(canonical('alice.example.com', path), platform());
			expect(result?.state).toBe('hit');
			expect(result!.response!.status).toBe(404);
			expect(result!.response!.headers.has('etag')).toBe(false);
			expect(result!.response!.headers.has('x-atmo-pageview')).toBe(false);
			expect(await body(result!.response!)).toBe('<p>nope</p>');
		}
	});

	it('a path a pattern matches (an item page not stored yet) renders live', async () => {
		await put(pageKey(DID, 'c', '!404'), '<p>nope</p>', meta({ routes }));
		const result = await fromStore(canonical('alice.example.com', '/blog/3knew'), platform());
		expect(result?.state).toBe('miss');
	});

	it('a page of the site with no copy renders live', async () => {
		await put(pageKey(DID, 'c', '!404'), '<p>nope</p>', meta({ routes }));
		const result = await fromStore(canonical('alice.example.com', '/about'), platform());
		expect(result?.state).toBe('miss');
	});

	it('without routes in the metadata (too large): live', async () => {
		await put(pageKey(DID, 'c', '!404'), '<p>nope</p>', meta());
		const result = await fromStore(canonical('alice.example.com', '/nope'), platform());
		expect(result?.state).toBe('miss');
	});

	it('`!404` itself is not an address', () => {
		expect(lookup(canonical('alice.example.com', '/!404'))).toMatchObject({ state: 'target' });
		expect(unknownPath('!404', routes)).toBe(true);
	});

	it('unknownPath', () => {
		expect(unknownPath('/', [])).toBe(false);
		expect(unknownPath('/about', routes)).toBe(false);
		expect(unknownPath('/blog/x', routes)).toBe(false);
		expect(unknownPath('/blog/', routes)).toBe(true);
		expect(unknownPath('/x', routes)).toBe(true);
	});
});

describe('the fallback', () => {
	it('a miss renders live and enqueues the site once', async () => {
		const p = platform();
		const result = await fromStore(canonical('alice.example.com'), p);
		expect(result?.state).toBe('miss');
		expect(result?.response).toBeUndefined();
		result!.after!(new Response('live', { status: 200 }));
		await Promise.all(waits);
		expect(sent).toEqual([{ did: DID, reason: 'miss' }]);
		// The same miss again in this isolate: not sent twice.
		const again = await fromStore(canonical('alice.example.com'), p);
		again!.after!(new Response('live', { status: 200 }));
		await Promise.all(waits);
		expect(sent).toHaveLength(1);
	});

	it('a DID the index does not know is not enqueued', async () => {
		indexHas.clear();
		const result = await fromStore(canonical('alice.example.com'), platform());
		result!.after!(new Response('live', { status: 200 }));
		await Promise.all(waits);
		expect(sent).toEqual([]);
	});

	it('a known site missing one page: only that path', async () => {
		await put(pageKey(DID, 'c', '!404'), '<p>nope</p>', meta({ routes: ['/', '/blog/:rkey'] }));
		const result = await fromStore(canonical('alice.example.com', '/blog/3knew'), platform());
		result!.after!(new Response('live', { status: 200 }));
		await Promise.all(waits);
		expect(sent).toEqual([{ did: DID, reason: 'miss', paths: ['/blog/3knew'] }]);
	});

	it('a custom domain miss names the domain', () => {
		expect(
			missMessage(
				{ did: DID, variant: 'h:alice.dev', path: '/', base: '', customDomain: 'alice.dev' },
				false,
				200
			)
		).toEqual({ did: DID, reason: 'miss', customDomains: ['alice.dev'] });
	});

	it('a live 404 or error is not enqueued', () => {
		const target = { did: DID, variant: 'c', path: '/', base: '/p/x' };
		expect(missMessage(target, false, 404)).toBeUndefined();
		expect(missMessage(target, false, 500)).toBeUndefined();
	});

	it('a KV failure falls back to a live render', async () => {
		kv.getWithMetadata = async () => {
			throw new Error('KV down');
		};
		const result = await fromStore(canonical('alice.example.com'), platform());
		expect(result).toMatchObject({ state: 'bypass', reason: 'read' });
	});

	it('a KV read slower than a second falls back to a live render', async () => {
		vi.useFakeTimers();
		try {
			kv.getWithMetadata = () => new Promise(() => {});
			const pending = fromStore(canonical('alice.example.com'), platform());
			await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS + 10);
			expect(await pending).toMatchObject({ state: 'bypass', reason: 'read' });
		} finally {
			vi.useRealTimers();
		}
	});

	it('no PAGES binding: bypass', async () => {
		const result = await fromStore(canonical('alice.example.com'), platform({ PAGES: undefined }));
		expect(result).toMatchObject({ state: 'bypass', reason: 'no store' });
	});
});

describe('asset paths', () => {
	it('Kit writes absolute asset URLs', () => {
		expect(KIT_PATHS.relative).toBe(false);
		const config = readFileSync(new URL('../../../../vite.config.ts', import.meta.url), 'utf8');
		expect(config).toMatch(/paths: KIT_PATHS/);
	});

	it('a render with relative asset URLs is recognised (and not stored)', () => {
		expect(RELATIVE_ASSETS.test('<link href="../_app/immutable/x.css">')).toBe(true);
		expect(RELATIVE_ASSETS.test('<script src="./_app/immutable/x.js">')).toBe(true);
		expect(RELATIVE_ASSETS.test('<link href="../../../_app/immutable/x.css">')).toBe(true);
		expect(RELATIVE_ASSETS.test('base: new URL("..", location).pathname.slice(0, -1)')).toBe(true);
		expect(RELATIVE_ASSETS.test('base: new URL("../..", location).pathname')).toBe(true);
		expect(RELATIVE_ASSETS.test('<link href="/_app/immutable/x.css"> base: ""')).toBe(false);
	});
});

describe('the asset archive', () => {
	const bucket = (objects: Record<string, string>) => ({
		got: [] as string[],
		async get(key: string) {
			this.got.push(key);
			return key in objects ? { body: new Response(objects[key]).body!, httpEtag: '"r2"' } : null;
		}
	});

	it('only immutable files, without traversal', () => {
		expect(archiveKey('/_app/immutable/chunks/A1.js')).toBe('_app/immutable/chunks/A1.js');
		expect(archiveKey('/_app/version.json')).toBeUndefined();
		expect(archiveKey('/_app/immutable/../env.js')).toBeUndefined();
		expect(archiveKey('/_app/immutable/%2e%2e/x')).toBeUndefined();
		expect(archiveKey('/_app/immutable/')).toBeUndefined();
	});

	it('the current build first; a 404 is looked up in the archive', async () => {
		const r2 = bucket({ '_app/immutable/chunks/old.js': 'old()' });
		const current = vi.fn(async () => new Response('nf', { status: 404 }));
		const response = await serveArchived(
			new Request('https://atmo.page/_app/immutable/chunks/old.js'),
			r2,
			current
		);
		expect(response.status).toBe(200);
		expect(await response.text()).toBe('old()');
		expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
		expect(response.headers.get('cache-control')).toContain('immutable');
		expect(response.headers.get('x-atmo-asset')).toBe('archive');
	});

	it('a file of the current build never touches R2', async () => {
		const r2 = bucket({});
		const response = await serveArchived(
			new Request('https://atmo.page/_app/immutable/chunks/new.js'),
			r2,
			async () => new Response('new()', { status: 200 })
		);
		expect(await response.text()).toBe('new()');
		expect(r2.got).toEqual([]);
	});

	it('not in the archive either: the 404', async () => {
		const response = await serveArchived(
			new Request('https://atmo.page/_app/immutable/chunks/gone.js'),
			bucket({}),
			async () => new Response('nf', { status: 404 })
		);
		expect(response.status).toBe(404);
	});

	it('any other path goes to the Worker untouched', async () => {
		const r2 = bucket({});
		const response = await serveArchived(
			new Request('https://atmo.page/p/x'),
			r2,
			async () => new Response('page', { status: 404 })
		);
		expect(response.status).toBe(404);
		expect(r2.got).toEqual([]);
	});

	it('content types', () => {
		expect(contentType('a.css')).toBe('text/css; charset=utf-8');
		expect(contentType('a.woff2')).toBe('font/woff2');
		expect(contentType('a.unknown')).toBe('application/octet-stream');
	});
});

describe('a handle change (base bypass)', () => {
	const renderDb = () => createSqliteDatabase(':memory:') as unknown as D1Database;

	it('the handle the DID document claims now, with copies under the old one: enqueued', async () => {
		actors.set('alice.new', DID);
		claimedNow.handle = 'alice.new';
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta({ base: '/p/alice.example.com' }));
		const p = platform({ RENDER_DB: renderDb() });
		const result = await fromStore(canonical('alice.new'), p);
		expect(result).toMatchObject({ state: 'bypass', reason: 'base' });
		await Promise.all(waits);
		expect(sent).toEqual([{ did: DID, reason: 'handle' }]);
		// Once per isolate and ten minutes.
		await fromStore(canonical('alice.new'), p);
		await Promise.all(waits);
		expect(sent).toHaveLength(1);
	});

	it('another spelling (/p/<did>, a handle not claimed) is not enqueued', async () => {
		claimedNow.handle = 'alice.example.com';
		await put(pageKey(DID, 'c', '/'), '<p>home</p>', meta({ base: '/p/alice.example.com' }));
		actors.set('ALICE.example.com', DID);
		const p = platform({ RENDER_DB: renderDb() });
		await fromStore(canonical(DID), p);
		await fromStore(canonical('ALICE.example.com'), p);
		await Promise.all(waits);
		expect(sent).toEqual([]);
	});
});
