import { AsyncLocalStorage } from 'node:async_hooks';
import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ dev: false }));
vi.mock('$app/env/private', () => ({ THEME_PREVIEW: '' }));
const env = vi.hoisted(() => ({ PUBLIC_HOMEPAGE: '' as string }));
vi.mock('$app/env/public', async (original) => {
	const actual = await original<object>();
	return {
		...actual,
		get PUBLIC_HOMEPAGE() {
			return env.PUBLIC_HOMEPAGE;
		}
	};
});
import type { RequestEvent } from '@sveltejs/kit';
import { canStorePage, ogRenderLease, pageCacheKey, resolvePublicPage } from './public-page-cache';

function event(
	headers: HeadersInit = {},
	path = '/',
	route = '/[[actor=actor]]/(pages)',
	overrides: Record<string, unknown> = {}
): RequestEvent {
	const request = new Request(`https://blento.app${path}`, {
		headers: { accept: 'text/html', ...headers }
	});
	return {
		request,
		url: new URL(request.url),
		route: { id: route },
		locals: { did: null },
		isDataRequest: false,
		isSubRequest: false,
		...overrides
	} as unknown as RequestEvent;
}
const cachePlatform = (cache: unknown) =>
	({ caches: { default: cache } }) as unknown as App.Platform;
function html(body = 'public', extra: HeadersInit = {}) {
	return new Response(body, {
		headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public, s-maxage=60', ...extra }
	});
}

describe('public page cache eligibility', () => {
	it('separates original domains, incoming hostnames, paths and HTML', () => {
		const a = pageCacheKey(event({ 'X-Custom-Domain': 'one.example' }))!;
		const b = pageCacheKey(event({ 'X-Custom-Domain': 'two.example' }))!;
		expect(a.url).not.toBe(b.url);
		expect(a.url).not.toBe(pageCacheKey(event())!.url);
		expect(pageCacheKey(event({}, '/alice.test'))!.url).not.toBe(pageCacheKey(event())!.url);
		const otherUrl = new URL('https://staging.blento.app/');
		const otherHost = event({}, '/', undefined, {
			url: otherUrl,
			request: new Request(otherUrl, { headers: { accept: 'text/html' } })
		});
		expect(pageCacheKey(otherHost)!.url).not.toBe(pageCacheKey(event())!.url);
	});

	it('never shares one homepage for different layouts, but keeps caching sites', () => {
		env.PUBLIC_HOMEPAGE = '1';
		try {
			const plain = (path: string) => event({}, path, undefined, { params: {} });
			expect(pageCacheKey(plain('/'))).toBeDefined();
			expect(pageCacheKey(plain('/?layout=music&theme=Candy'))).toBeUndefined();
			// A site served at the root of its own domain keeps its cache whatever the query.
			expect(
				pageCacheKey(
					event({ 'X-Custom-Domain': 'one.example' }, '/?x=1', undefined, { params: {} })
				)
			).toBeDefined();
		} finally {
			env.PUBLIC_HOMEPAGE = '';
		}
	});

	it('bypasses remote-function requests', () => {
		expect(
			pageCacheKey(
				event({ 'x-sveltekit-pathname': '/' }, '/_app/remote/x/y', undefined, {
					isRemoteRequest: true
				})
			)
		).toBeUndefined();
	});
	it.each(['authorization', 'range'])('bypasses %s', (header) => {
		expect(pageCacheKey(event({ [header]: 'value' }))).toBeUndefined();
	});
	it('shares the copy with visitors who have cookies: the page is the same for everyone', () => {
		const key = pageCacheKey(event({ cookie: 'did=session; signed_in=1' }))!;
		expect(key.url).toBe(pageCacheKey(event())!.url);
		// Other routes still keep cookie-bearing requests out.
		expect(pageCacheKey(event({ cookie: 'a=1' }, '/api/x', '/api/x'))).toBeUndefined();
	});
	it('bypasses auth, mutations, queries, data requests, invalid domains and interactive routes', () => {
		const auth = event();
		auth.locals.did = 'did:plc:example';
		expect(pageCacheKey(auth)).toBeUndefined();
		const post = event({}, '/', undefined, {
			request: new Request('https://blento.app/', { method: 'POST' })
		});
		expect(pageCacheKey(post)).toBeUndefined();
		const data = event({}, '/', undefined, { isDataRequest: true });
		expect(pageCacheKey(data)).toBeUndefined();
		expect(pageCacheKey(event({}, '/?og-render=1'), undefined, { ogLease: true })).toBeUndefined();
		expect(pageCacheKey(event({ 'X-Custom-Domain': 'one.example,two.example' }))).toBeUndefined();
		expect(pageCacheKey(event({}, '/edit', '/[[actor=actor]]/(pages)/edit'))).toBeUndefined();
		expect(pageCacheKey(event({ accept: 'application/json' }))).toBeUndefined();
	});
	it('ignores other query parameters: one key with or without them', () => {
		const plain = pageCacheKey(event({}, '/alice.test'))!.url;
		for (const query of [
			'?x=1',
			'?preset=minimal-1',
			'?secret=abc',
			'?error=auth_failed',
			'?og-render=guess',
			'?'
		]) {
			expect(pageCacheKey(event({}, `/alice.test${query}`))!.url).toBe(plain);
		}
	});
	it('og-render bypasses only with the lease of a screenshot under way', async () => {
		const leases = new Map([
			['lease-1', Date.now() + 60_000],
			['old', Date.now() - 1]
		]);
		const platform = {
			env: {
				DB: {
					prepare: () => ({
						bind: (token: string, now: number) => ({
							first: async () => ((leases.get(token) ?? 0) > now ? { ok: 1 } : null)
						})
					})
				}
			}
		} as unknown as App.Platform;
		const url = (query: string) => new URL(`https://blento.app/alice.test${query}`);
		expect(await ogRenderLease(url('?og-render=lease-1'), platform)).toBe(true);
		expect(await ogRenderLease(url('?og-render=old'), platform)).toBe(false);
		expect(await ogRenderLease(url('?og-render=guess'), platform)).toBe(false);
		expect(await ogRenderLease(url('?og-render=lease-1'))).toBe(false);
		const failing = {
			env: {
				DB: {
					prepare: () => {
						throw new Error('no table');
					}
				}
			}
		} as unknown as App.Platform;
		expect(await ogRenderLease(url('?og-render=lease-1'), failing)).toBe(false);
	});
	it('refuses cookies, private responses, non-HTML and unexpected Vary', () => {
		expect(canStorePage(html())).toBe(true);
		const unsafeHeaders: HeadersInit[] = [
			{ 'Set-Cookie': 'did=secret' },
			{ 'Cache-Control': 'private, no-store' },
			{ Vary: 'Cookie' },
			{ 'Content-Type': 'application/json' }
		];
		for (const headers of unsafeHeaders) {
			expect(canStorePage(html('sensitive', headers))).toBe(false);
		}
	});
});

describe('public page cache reads and concurrent misses', () => {
	it('uses independently consumable streams for coalesced public responses', async () => {
		const e = event({}, '/coalesced.test');
		const match = vi.fn(async () => undefined),
			put = vi.fn(async () => {});
		const platform = cachePlatform({ match, put });
		const render = vi.fn(async () => {
			await new Promise((r) => setTimeout(r, 5));
			return html();
		});
		const responses = await Promise.all(
			Array.from({ length: 10 }, () => resolvePublicPage(e, render, platform))
		);
		expect(await Promise.all(responses.map((r) => r.text()))).toEqual(Array(10).fill('public'));
		expect(render).toHaveBeenCalledTimes(1);
		expect(put).toHaveBeenCalledTimes(1);
	});
	it('gives each concurrent request a body it can read in its own context', async () => {
		// Like a Worker: a response's body belongs to the request that rendered it. Reading or
		// cloning it from another request throws.
		const context = new AsyncLocalStorage<number>();
		class Owned extends Response {
			owner = context.getStore();
			check() {
				if (context.getStore() !== this.owner) {
					throw new Error('Cannot perform I/O on behalf of a different request.');
				}
			}
			override clone(): Response {
				this.check();
				return super.clone();
			}
			override get body() {
				this.check();
				return super.body;
			}
			override text() {
				this.check();
				return super.text();
			}
			override arrayBuffer() {
				this.check();
				return super.arrayBuffer();
			}
		}
		const e = event({}, '/owned-body.test');
		const put = vi.fn(async () => {});
		const platform = cachePlatform({ match: async () => undefined, put });
		const render = vi.fn(async () => {
			await new Promise((r) => setTimeout(r, 5));
			return new Owned('<p>page</p>', { headers: html().headers });
		});
		const responses = await Promise.all(
			Array.from({ length: 8 }, (_, id) =>
				context.run(id, async () => {
					const response = await resolvePublicPage(e, render, platform);
					// Read later, in this request's own context, as the runtime would.
					await new Promise((r) => setTimeout(r, 1));
					return { cache: response.headers.get('X-Blento-Cache'), text: await response.text() };
				})
			)
		);
		expect(render).toHaveBeenCalledTimes(1);
		expect(put).toHaveBeenCalledTimes(1);
		expect(responses).toEqual(Array(8).fill({ cache: 'MISS', text: '<p>page</p>' }));
	});
	it('never shares unexpected Set-Cookie responses; renders once per caller', async () => {
		const e = event({}, '/cookie-response.test');
		const platform = cachePlatform({ match: async () => undefined, put: vi.fn() });
		let count = 0;
		const render = vi.fn(async () => {
			const n = ++count;
			await new Promise((r) => setTimeout(r, 5));
			return html(String(n), { 'Set-Cookie': `id=${n}` });
		});
		const responses = await Promise.all([
			resolvePublicPage(e, render, platform),
			resolvePublicPage(e, render, platform)
		]);
		expect(await Promise.all(responses.map((r) => r.text()))).toEqual(['1', '2']);
		expect(render).toHaveBeenCalledTimes(2);
		for (const response of responses) {
			expect(response.headers.get('Cache-Control')).toBe('private, no-store');
		}
	});
	it('keeps public page responses public with cookies, and makes others private', async () => {
		const page = await resolvePublicPage(event({ Cookie: 'signed_in=1' }), async () => html());
		expect(page.headers.get('Cache-Control')).toBe('public, s-maxage=60');
		const other = await resolvePublicPage(
			event({ Cookie: 'harmless=1' }, '/x', '/api/x'),
			async () => html()
		);
		expect(other.headers.get('Cache-Control')).toBe('private, no-store');
		const setsCookie = await resolvePublicPage(event(), async () =>
			html('x', { 'Set-Cookie': 'a=1' })
		);
		expect(setsCookie.headers.get('Cache-Control')).toBe('private, no-store');
	});
	it('allows generic browser/crawler accepts, but not JSON-only responses', () => {
		expect(pageCacheKey(event({ accept: '*/*' }))).toBeDefined();
		expect(pageCacheKey(event({ accept: 'application/json' }))).toBeUndefined();
	});
	it('returns a cache hit without SSR', async () => {
		const e = event();
		const platform = cachePlatform({ match: async () => html('cached') });
		const render = vi.fn();
		const response = await resolvePublicPage(e, render, platform);
		expect(response.headers.get('X-Blento-Cache')).toBe('HIT');
		expect(await response.text()).toBe('cached');
		expect(render).not.toHaveBeenCalled();
	});
});
