/** hooks.server.ts with the page store on: a hit skips the render and the Cache API; a miss falls back. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

vi.mock('$app/env', () => ({ building: false, dev: false }));
vi.mock('$app/env/private', () => ({ THEME_PREVIEW: '' }));
vi.mock('$app/env/public', async (original) => ({
	...(await original<Record<string, unknown>>()),
	PUBLIC_SUBDOMAINS: 'true',
	PUBLIC_SUBDOMAIN_ROOT: 'atmo.page',
	PUBLIC_DOMAIN: 'https://atmo.page'
}));
vi.mock('#lib/atproto/server/oauth.ts', () => ({
	RELOGIN_COOKIE: 'x',
	getAuth: () => ({
		handle: ({ event, resolve }: never) => (resolve as never as (e: unknown) => unknown)(event)
	})
}));
vi.mock('#lib/atproto/settings.ts', () => ({ SITE: 'https://atmo.page' }));
const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
vi.mock('#lib/helpers/actor.ts', () => ({ getActor: async () => DID }));
const logged = vi.hoisted(() => [] as unknown[]);
vi.mock('#lib/helpers/analytics.ts', () => ({
	logPageview: (_p: unknown, e: unknown) => logged.push(e)
}));
const cache = vi.hoisted(() => ({ match: vi.fn(), put: vi.fn() }));
const env = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock('#lib/server/platform.ts', () => ({
	getPlatform: () => ({ env, ctx: { waitUntil: () => {} }, caches: { default: cache } })
}));

const { handle } = await import('../../../hooks.server.ts');
const { pageKey, gzip } = await import('./render.ts');
const { resetServeState } = await import('./serve.ts');

const stored = new Map<string, { value: ArrayBuffer; metadata: unknown }>();
const kv = {
	async getWithMetadata(key: string) {
		const found = stored.get(key);
		return found
			? { value: new Response(found.value).body, metadata: found.metadata }
			: { value: null, metadata: null };
	}
};

function event(path: string, headers: Record<string, string> = {}) {
	const url = `https://atmo.page${path}`;
	return {
		request: new Request(url, { headers: { accept: 'text/html', ...headers } }),
		url: new URL(url),
		route: { id: '/p/[actor=actor]/[...path]' },
		params: { actor: 'alice.example.com', path: path.split('/').slice(3).join('/') },
		locals: {} as App.Locals,
		cookies: { get: () => undefined, set: vi.fn(), delete: vi.fn(), serialize: vi.fn() },
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent;
}

const live = vi.fn(
	async () =>
		new Response('<p>live</p>', {
			headers: {
				'content-type': 'text/html',
				'cache-control': 'public, s-maxage=60',
				'x-atmo-pageview': `${DID} alice.example.com self`
			}
		})
);

beforeEach(async () => {
	stored.clear();
	logged.length = 0;
	live.mockClear();
	cache.match.mockReset();
	cache.put.mockReset();
	resetServeState();
	Object.assign(env, { PAGE_STORE: '1', PAGES: kv });
	stored.set(pageKey(DID, 'c', '/'), {
		value: await gzip('<p>stored</p>'),
		metadata: {
			did: DID,
			renderedAt: 1,
			etag: 'e1',
			csp: { scripts: [], styles: [], reportOnly: true },
			pageview: `${DID} alice.example.com self`,
			base: '/p/alice.example.com'
		}
	});
});

describe('hooks with PAGE_STORE=1', () => {
	it('a hit: no render, no Cache API, the view counted, the internal header gone', async () => {
		const response = await handle({ event: event('/p/alice.example.com'), resolve: live });
		expect(response.status).toBe(200);
		expect(response.headers.get('x-atmo-store')).toBe('hit');
		expect(response.headers.has('x-atmo-pageview')).toBe(false);
		expect(live).not.toHaveBeenCalled();
		expect(cache.match).not.toHaveBeenCalled();
		expect(logged).toHaveLength(1);
	});

	it('a 304 counts too', async () => {
		const response = await handle({
			event: event('/p/alice.example.com', { 'if-none-match': '"e1"' }),
			resolve: live
		});
		expect(response.status).toBe(304);
		expect(logged).toHaveLength(1);
	});

	it('a miss renders live through the Cache API, marked miss', async () => {
		const response = await handle({ event: event('/p/alice.example.com/other'), resolve: live });
		expect(live).toHaveBeenCalledOnce();
		expect(cache.match).toHaveBeenCalledOnce();
		expect(response.headers.get('x-atmo-store')).toBe('miss');
		expect(await response.text()).toBe('<p>live</p>');
	});

	it('a bypass (og-render) renders live, marked bypass', async () => {
		const response = await handle({
			event: event('/p/alice.example.com?og-render=x'),
			resolve: live
		});
		expect(live).toHaveBeenCalledOnce();
		expect(response.headers.get('x-atmo-store')).toBe('bypass');
	});

	it('off: no header, the live path as before', async () => {
		env.PAGE_STORE = '';
		const response = await handle({ event: event('/p/alice.example.com'), resolve: live });
		expect(live).toHaveBeenCalledOnce();
		expect(response.headers.has('x-atmo-store')).toBe(false);
	});
});
