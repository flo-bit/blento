/** Main's route handlers with synthetic Kit route IDs. Not a test of the old edge or DNS. */
import { expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const canonical = 'https://pages.test';
const free = 'https://alice.pages.test';
const custom = { 'X-Custom-Domain': 'portfolio.test' };
const root = '/[[actor=actor]]/(pages)';
const prefixed = '/p/[actor=actor]/[...path]';
const catchAll = '/[...path]';
vi.mock('$app/env', () => ({ building: false, dev: false }));
vi.mock('$app/env/private', () => ({ THEME_PREVIEW: '' }));
vi.mock('$app/env/public', () => ({
	PUBLIC_SUBDOMAINS: 'true',
	PUBLIC_SUBDOMAIN_ROOT: 'pages.test',
	PUBLIC_HOMEPAGE: '1',
	PUBLIC_DOMAIN: 'https://pages.test',
	PUBLIC_HANDLE: '',
	PUBLIC_ATMO_WRITE: '0',
	PUBLIC_ATMO_WRITE_DIDS: ''
}));
vi.mock('#lib/atproto/settings.ts', () => ({ SITE: 'https://pages.test' }));
vi.mock('#lib/atproto/index.ts', () => ({
	resolveHandle: async ({ handle }: { handle: string }) => (handle === 'new.test' ? did : undefined)
}));
vi.mock('#lib/subdomains/resolve.ts', () => ({
	resolveSubdomain: async (_: unknown, name: string) => (name === 'alice' ? did : undefined)
}));
vi.mock('#lib/server/platform.ts', () => ({
	getPlatform: () => ({
		env: {
			CUSTOM_DOMAINS: { get: async (name: string) => (name === 'portfolio.test' ? did : null) }
		}
	})
}));
vi.mock('#lib/page-editor/load.server.ts', () => ({}));
vi.mock('#lib/home/iterations/home-state.ts', () => ({ homeTheme: () => ({ css: '' }) }));
const view = vi.fn(async () => ({ view: { theme: { css: '' }, handle: 'new.test' }, data: {} }));
vi.mock('./view.server.ts', () => ({ loadView: view }));
const preview = vi.fn(async () => new Response('preview'));
vi.mock('#lib/og/serve.server.ts', () => ({ serveShareCard: preview }));
const auth = vi.fn(async ({ event, resolve }) => resolve(event));
vi.mock('#lib/atproto/server/oauth.ts', () => ({
	RELOGIN_COOKIE: 'old',
	getAuth: () => ({ handle: auth })
}));

const { handle } = await import('../../hooks.server.ts');
const { load: layout } = await import('../../routes/[[actor=actor]]/(pages)/+layout.server.ts');
const { load: site } = await import('../../routes/p/[actor=actor]/[...path]/+page.server.ts');
const { load: deep } = await import('../../routes/[...path]/+page.server.ts');
const { GET: share } = await import('../../routes/[[actor=actor]]/og.jpg/+server.ts');
const { GET: screenshot } = await import('../../routes/[[actor=actor]]/og-new.png/+server.ts');

function event(
	path: string,
	id: string,
	params = {},
	origin = canonical,
	headers = {},
	method = 'GET'
) {
	const url = new URL(origin + path);
	return {
		url,
		request: new Request(url, { headers, method }),
		route: { id },
		params,
		locals: { did: null },
		cookies: { get: () => undefined },
		setHeaders: vi.fn()
	};
}

it('canonical root is the product home; actor shortcut keeps the query, not arbitrary old paths', async () => {
	expect(await layout(event('/', root) as never)).toMatchObject({ homepage: true });
	const query = '?tag=a%2Fb&tag=c';
	await expect(
		layout(event('/new.test' + query, root, { actor: 'new.test' }) as never)
	).rejects.toMatchObject({ status: 307, location: '/p/new.test' + query });
	await expect(
		deep(event('/new.test/archive', catchAll, { path: 'new.test/archive' }) as never)
	).rejects.toMatchObject({ status: 404 });
});

it('a renamed handle has no alias; the new handle and stable DID still work', async () => {
	for (const actor of ['new.test', did]) {
		await site(
			event(`/p/${actor}/archive?ref=one&preset=other`, prefixed, {
				actor,
				path: 'archive'
			}) as never
		);
		expect(view).toHaveBeenLastCalledWith(
			expect.objectContaining({ did, base: `/p/${actor}`, path: '/archive', preset: undefined })
		);
	}
	await expect(
		site(event('/p/old.test', prefixed, { actor: 'old.test', path: '' }) as never)
	).rejects.toMatchObject({ status: 404 });
});

it.each([
	[free, {}],
	[canonical, custom]
] as const)('root site via %s', async (origin, headers) => {
	await layout(event('/', root, {}, origin, headers) as never);
	expect(view).toHaveBeenLastCalledWith(expect.objectContaining({ did, path: '/', base: '' }));
	await deep(event('/work/new?ref=one', catchAll, { path: 'work/new' }, origin, headers) as never);
	expect(view).toHaveBeenLastCalledWith(
		expect.objectContaining({ did, path: '/work/new', base: '' })
	);
	await expect(
		site(
			event(
				'/p/new.test/archive?ref=one',
				prefixed,
				{ actor: 'new.test', path: 'archive' },
				origin,
				headers
			) as never
		)
	).rejects.toMatchObject({ status: 308, location: '/archive' });
});

it('a shared screenshot URL without a stored image redirects to the default asset', async () => {
	const response = await screenshot(
		event(`/${did}/og-new.png?v=123`, '/[[actor=actor]]/og-new.png', { actor: did }) as never
	);
	expect(response.status).toBe(302);
	expect(response.headers.get('location')).toBe('/og-default.png');
});

it('share images take their path from p, not the version or referral query', async () => {
	const id = '/[[actor=actor]]/og.jpg';
	await share(event(`/${did}/og.jpg?p=%2Fwork%2Fnew&v=123&ref=test`, id, { actor: did }) as never);
	expect(preview).toHaveBeenLastCalledWith(expect.objectContaining({ did, path: '/work/new' }));
	await share(event('/og.jpg', id, {}, free) as never);
	expect(preview).toHaveBeenLastCalledWith(expect.objectContaining({ did, path: '/' }));
	await expect(
		share(event('/new.test/og.jpg?p=relative', id, { actor: 'new.test' }) as never)
	).rejects.toMatchObject({ status: 400 });
});

it('a verification path reaching the catch-all is not a dedicated verification endpoint', async () => {
	const path = '.well-known/atproto-did';
	await expect(deep(event('/' + path, catchAll, { path }) as never)).rejects.toMatchObject({
		status: 404
	});
	await deep(event('/' + path, catchAll, { path }, free) as never);
	expect(view).toHaveBeenLastCalledWith(expect.objectContaining({ did, path: '/' + path }));
});

it.each(['', 'did=owner.session; signed_in=1'])(
	'public read skips session restoration (cookie: %s)',
	async (cookie) => {
		auth.mockClear();
		const input = event('/p/new.test', prefixed, { actor: 'new.test' }, canonical, {
			cookie
		}) as unknown as RequestEvent;
		const response = await handle({
			event: input,
			resolve: async (ev) => new Response(ev.locals.did ?? 'public')
		});
		expect(await response.text()).toBe('public');
		expect(auth).not.toHaveBeenCalled();
	}
);

it('signed-out editor requests go to login instead of the published site', async () => {
	await expect(
		layout(event('/new.test/edit', root + '/edit', { actor: 'new.test' }) as never)
	).rejects.toMatchObject({ status: 303, location: '/login' });
});

it.each([
	['/new.test/edit', root + '/edit', 'GET'],
	['/oauth/callback?code=fake', catchAll, 'GET'],
	['/api/session', '/api/session', 'GET'],
	['/api/verify-domain', '/api/verify-domain', 'POST'],
	['/_app/immutable/app.js', catchAll, 'GET'],
	['/xrpc/test', '/xrpc/[...path]', 'POST']
])('canonical hook passes %s to auth and resolution without redirect', async (path, id, method) => {
	auth.mockClear();
	const input = event(path, id, {}, canonical, {}, method) as unknown as RequestEvent;
	const response = await handle({
		event: input,
		resolve: async (ev) => new Response(ev.request.url)
	});
	expect(auth).toHaveBeenCalledOnce();
	expect(await response.text()).toBe(canonical + path);
});

it.each([
	[free, '/oauth/callback?code=fake', '/login'],
	[free, '/api/subdomain', '/login'],
	['https://www.pages.test', '/new.test/archive?ref=a', '/new.test/archive?ref=a']
])('hook redirects %s%s on the canonical origin', async (origin, path, target) => {
	const input = event(path, catchAll, {}, origin) as unknown as RequestEvent;
	const response = await handle({ event: input, resolve: vi.fn() });
	expect(response.status).toBe(303);
	expect(response.headers.get('location')).toBe(canonical + target);
});
