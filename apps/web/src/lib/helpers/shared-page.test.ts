/**
 * A public page is the same for every visitor (planning/page-cache.md §7.1): through the real
 * `handle` hook, an anonymous and a signed-in request for the same page get byte-identical HTML
 * from one cached copy, no session is restored for it, page views are counted where the page is
 * served (cache hits included, once each), and the `signed_in` hint follows the session.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

vi.mock('$app/env', () => ({ building: false, dev: false }));
vi.mock('$app/env/private', () => ({ THEME_PREVIEW: '' }));
vi.mock('$app/env/public', () => ({ PUBLIC_SUBDOMAINS: '', PUBLIC_DOMAIN: 'https://atmo.page' }));
const auth = vi.hoisted(() => ({ handle: vi.fn() }));
vi.mock('#lib/atproto/server/oauth.ts', () => ({ RELOGIN_COOKIE: 'x', getAuth: () => auth }));
vi.mock('#lib/atproto/settings.ts', () => ({ SITE: 'https://atmo.page' }));

const store = new Map<string, Response>();
const cache = {
	match: vi.fn(async (key: Request) => store.get(key.url)?.clone()),
	put: vi.fn(async (key: Request, response: Response) => void store.set(key.url, response))
};
const product = vi.fn();
const writeDataPoint = vi.fn();
vi.mock('#lib/server/platform.ts', () => ({
	getPlatform: () => ({
		env: { ANALYTICS: { writeDataPoint }, PRODUCT_EVENTS: { writeDataPoint: product } },
		caches: { default: cache }
	})
}));

const { handle } = await import('../../hooks.server');
const { PAGEVIEW_HEADER, pageviewHeader } = await import('./pageview');

type Jar = Map<string, { value: string; maxAge?: number }>;

function event(url: string, cookie: string, route = '/p/[actor=actor]/[...path]', method = 'GET') {
	const request = new Request(url, {
		method,
		headers: { accept: 'text/html', ...(cookie ? { cookie } : {}) }
	});
	const jar: Jar = new Map();
	const locked = { done: false };
	for (const part of cookie.split(';')) {
		const [name, value] = part.trim().split('=');
		if (name) jar.set(name, { value });
	}
	const cookies = {
		get: (name: string) => {
			const entry = jar.get(name);
			return entry && entry.maxAge !== 0 ? entry.value : undefined;
		},
		set: vi.fn((name: string, value: string, options: { maxAge?: number }) => {
			// As Kit: once `resolve` has finished, `cookies.set` throws (cookies_set_after_response).
			if (locked.done) throw new Error('cookies_set_after_response');
			jar.set(name, { value, maxAge: options.maxAge });
		}),
		delete: vi.fn((name: string) => jar.set(name, { value: '', maxAge: 0 })),
		serialize: (name: string, value: string, options: { maxAge?: number }) =>
			`${name}=${value}; Max-Age=${options.maxAge}; Path=/; SameSite=Lax; Secure`
	};
	return {
		request,
		url: new URL(url),
		route: { id: route },
		locals: {} as App.Locals,
		cookies,
		isDataRequest: false,
		isSubRequest: false,
		locked
	} as unknown as RequestEvent;
}

/** Calls `resolve` the way Kit does: the cookie jar is closed once it has finished. */
async function kitResolve(
	ev: RequestEvent,
	resolve: (ev: RequestEvent) => Response | Promise<Response>
) {
	try {
		return await resolve(ev);
	} finally {
		(ev as unknown as { locked: { done: boolean } }).locked.done = true;
	}
}

/** What the page route renders: the same for everyone, named for the page-view count. */
const render = vi.fn(async (ev: RequestEvent) => {
	return new Response(`<html>site of alice, viewer=${ev.locals.did ?? 'none'}</html>`, {
		headers: {
			'content-type': 'text/html',
			'cache-control': 'public, s-maxage=60, stale-while-revalidate=600',
			...pageviewHeader({ did: 'did:plc:alice', handle: 'alice.test', page: 'self' })
		}
	});
});

beforeEach(() => {
	store.clear();
	vi.clearAllMocks();
	auth.handle.mockImplementation(async ({ event, resolve }) => {
		event.locals.did = event.cookies.get('did') ? 'did:plc:bob' : null;
		return kitResolve(event, resolve);
	});
});

it('counts only a callback that establishes sign-in and preserves the redirect', async () => {
	const redirect = new Response(null, { status: 303 });
	for (const success of [false, true]) {
		auth.handle.mockImplementationOnce(async ({ event }) => {
			if (success) event.cookies.set('did', 'new', { path: '/' });
			throw redirect;
		});
		await expect(
			handle({ event: event('https://atmo.page/oauth/callback', ''), resolve: render })
		).rejects.toBe(redirect);
		expect(product).toHaveBeenCalledTimes(success ? 1 : 0);
	}
	expect(product).toHaveBeenCalledWith({ blobs: ['sign_in_complete'] });
	expect(writeDataPoint).not.toHaveBeenCalled();
});

it('keeps the count endpoint out of sessions, owner metrics and page rendering', async () => {
	const ev = event('https://atmo.page/api/product-event', '', undefined, 'POST');
	ev.request.headers.set('Origin', 'null');
	ev.request.headers.set('Sec-Fetch-Site', 'same-origin');
	ev.request.headers.set('X-Atmo-Event', 'home');
	expect((await handle({ event: ev, resolve: render })).status).toBe(204);
	expect(product).toHaveBeenCalledWith({ blobs: ['home'] });
	expect(auth.handle).not.toHaveBeenCalled();
	expect(render).not.toHaveBeenCalled();
	expect(writeDataPoint).not.toHaveBeenCalled();
});

describe('shared public pages', () => {
	it('anonymous and signed-in visitors get the same bytes from one cached copy', async () => {
		const url = 'https://atmo.page/p/alice.test';
		const anonymous = await handle({ event: event(url, ''), resolve: render });
		const signedIn = await handle({
			event: event(url, 'did=bob.session; signed_in=1'),
			resolve: render
		});
		const a = await anonymous.text();
		const b = await signedIn.text();
		expect(a).toBe(b);
		expect(a).toContain('viewer=none');
		// One render; the signed-in visitor got the cached copy without restoring a session.
		expect(render).toHaveBeenCalledOnce();
		expect(auth.handle).not.toHaveBeenCalled();
		expect(signedIn.headers.get('x-blento-cache')).toBe('HIT');
		expect(signedIn.headers.has('set-cookie')).toBe(false);
		expect(anonymous.headers.get('cache-control')).toMatch(/public/);
		// The internal page-view header never leaves the Worker.
		expect(anonymous.headers.has(PAGEVIEW_HEADER)).toBe(false);
		expect(signedIn.headers.has(PAGEVIEW_HEADER)).toBe(false);
	});

	it('counts every served view once, cache hits included', async () => {
		const url = 'https://atmo.page/p/alice.test';
		for (let i = 0; i < 3; i++) await handle({ event: event(url, ''), resolve: render });
		expect(render).toHaveBeenCalledOnce();
		expect(writeDataPoint).toHaveBeenCalledTimes(3);
		expect(product).not.toHaveBeenCalled();
		expect(writeDataPoint).toHaveBeenLastCalledWith({
			indexes: ['did:plc:alice'],
			blobs: ['did:plc:alice', 'alice.test', 'self', '', '']
		});
	});

	it('does not count data requests or bots', async () => {
		const url = 'https://atmo.page/p/alice.test';
		const data = event(url, '');
		(data as { isDataRequest: boolean }).isDataRequest = true;
		await handle({ event: data, resolve: render });
		const bot = event(url, '');
		bot.request.headers.set('user-agent', 'Googlebot');
		await handle({ event: bot, resolve: render });
		expect(writeDataPoint).not.toHaveBeenCalled();
	});

	it('a session from before the hint goes through sign-in once, which sets the hint', async () => {
		const url = 'https://atmo.page/p/alice.test';
		const response = await handle({ event: event(url, 'did=bob.session'), resolve: render });
		expect(auth.handle).toHaveBeenCalledOnce();
		expect(response.status).toBe(200);
		expect(await response.text()).toContain('viewer=did:plc:bob');
		expect(response.headers.get('set-cookie')).toMatch(/^signed_in=1; Max-Age=15552000/);
		expect(response.headers.get('cache-control')).toBe('private, no-store');
		// Never stored: that response may carry cookies.
		expect(cache.put).not.toHaveBeenCalled();
	});

	it('clears the hint when the session is gone', async () => {
		auth.handle.mockImplementation(async ({ event, resolve }) => {
			// The library drops a session it cannot restore.
			event.cookies.delete('did', { path: '/' });
			event.locals.did = null;
			return kitResolve(event, resolve);
		});
		const response = await handle({
			event: event('https://atmo.page/api/session', 'did=gone; signed_in=1', '/api/session'),
			resolve: vi.fn(async () => new Response('{"did":null}'))
		});
		expect(response.status).toBe(200);
		expect(response.headers.get('set-cookie')).toMatch(/^signed_in=; Max-Age=0/);
	});

	it.each(['/api/session', '/login'])(
		'a stale hint with no session: %s answers and clears the hint',
		async (path) => {
			const response = await handle({
				event: event(`https://atmo.page${path}`, 'signed_in=1', path),
				resolve: vi.fn(async () => new Response('ok'))
			});
			expect(response.status).toBe(200);
			expect(await response.text()).toBe('ok');
			expect(response.headers.get('set-cookie')).toMatch(/^signed_in=; Max-Age=0/);
			expect(response.headers.get('cache-control')).toBe('private, no-store');
		}
	);

	it('clears the hint on sign-out', async () => {
		auth.handle.mockImplementation(async ({ event }) => {
			event.cookies.delete('did', { path: '/' });
			return new Response('{}', { headers: { 'set-cookie': 'did=; Max-Age=0; Path=/' } });
		});
		const response = await handle({
			event: event('https://atmo.page/oauth/logout', 'did=s; signed_in=1', null as never, 'POST'),
			resolve: vi.fn()
		});
		const cookies = response.headers.getSetCookie();
		expect(cookies).toContain('did=; Max-Age=0; Path=/');
		expect(cookies.some((c) => /^signed_in=; Max-Age=0/.test(c))).toBe(true);
	});

	it('restores the session for remote functions and the editor', async () => {
		await handle({
			event: event(
				'https://atmo.page/_app/remote/abc/q',
				'did=s; signed_in=1',
				'/p/[actor=actor]/[...path]'
			),
			resolve: vi.fn(async () => new Response('{}'))
		});
		await handle({
			event: event(
				'https://atmo.page/alice.test/edit',
				'did=s; signed_in=1',
				'/[[actor=actor]]/(pages)/edit'
			),
			resolve: vi.fn(async () => new Response('editor'))
		});
		expect(auth.handle).toHaveBeenCalledTimes(2);
	});
});
