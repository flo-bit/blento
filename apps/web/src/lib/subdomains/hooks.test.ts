import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RequestEvent } from '@sveltejs/kit';

vi.mock('$app/env', () => ({ building: false, dev: false }));
vi.mock('$app/env/public', () => ({
	PUBLIC_SUBDOMAINS: 'true',
	PUBLIC_SUBDOMAIN_ROOT: 'atmo.page',
	PUBLIC_DOMAIN: 'https://atmo.page'
}));
const auth = vi.hoisted(() => ({ handle: vi.fn() }));
vi.mock('#lib/atproto/server/oauth.ts', () => ({ RELOGIN_COOKIE: 'x', getAuth: () => auth }));
vi.mock('#lib/atproto/settings.ts', () => ({ SITE: 'https://atmo.page' }));
vi.mock('#lib/server/platform.ts', () => ({ getPlatform: () => ({ env: {} }) }));

function event(url: string, cookie = 'did=signed-session') {
	const request = new Request(url, { headers: { cookie, accept: 'text/html' } });
	const set = vi.fn();
	return {
		request,
		url: new URL(url),
		route: { id: '/[[actor=actor]]/(pages)' },
		locals: {} as App.Locals,
		cookies: { get: () => undefined, set, delete: vi.fn() },
		isDataRequest: false,
		isSubRequest: false
	} as unknown as RequestEvent & { cookies: { set: typeof set } };
}

beforeEach(() => {
	auth.handle.mockReset();
	auth.handle.mockImplementation(({ event, resolve }) => {
		event.locals.did = 'did:plc:signed-in';
		return resolve(event);
	});
});

describe('session cookie scope on subdomains', () => {
	it('never restores a session on a subdomain, even with a cookie', async () => {
		const { handle } = await import('../../hooks.server');
		const e = event('https://flo-bit.atmo.page/');
		const resolve = vi.fn(async (ev: RequestEvent) => {
			expect(ev.locals.did).toBeNull();
			return new Response('page', { headers: { 'content-type': 'text/html' } });
		});
		const response = await handle({ event: e, resolve });
		expect(auth.handle).not.toHaveBeenCalled();
		expect(resolve).toHaveBeenCalledOnce();
		expect(response.headers.has('set-cookie')).toBe(false);
		expect(e.cookies.set).not.toHaveBeenCalled();
	});

	it.each(['/oauth/callback', '/oauth-client-metadata.json', '/login', '/api/subdomain'])(
		'sends %s to the canonical site',
		async (path) => {
			const { handle } = await import('../../hooks.server');
			const response = await handle({
				event: event(`https://flo-bit.atmo.page${path}`),
				resolve: vi.fn()
			});
			expect(response.status).toBe(303);
			expect(response.headers.get('location')).toBe('https://atmo.page/login');
			expect(auth.handle).not.toHaveBeenCalled();
		}
	);

	it('www goes to the canonical site, path kept', async () => {
		const { handle } = await import('../../hooks.server');
		const response = await handle({
			event: event('https://www.atmo.page/docs?x=1'),
			resolve: vi.fn()
		});
		expect(response.headers.get('location')).toBe('https://atmo.page/docs?x=1');
	});

	it('restores sessions on the canonical origin as before', async () => {
		const { handle } = await import('../../hooks.server');
		await handle({
			event: event('https://atmo.page/'),
			resolve: vi.fn(async () => new Response())
		});
		expect(auth.handle).toHaveBeenCalledOnce();
	});

	it('the OAuth library sets host-only cookies (no Domain attribute)', async () => {
		// A Domain=atmo.page cookie would reach every <name>.atmo.page. Fail if an upgrade adds one.
		const source = await readFile(
			join(process.cwd(), 'node_modules/@svelte-atproto/oauth/dist/server/index.mjs'),
			'utf8'
		);
		const options = source.match(/function cookieOptions\([^)]*\) \{[\s\S]*?\n\}/)?.[0];
		expect(options).toContain('path: "/"');
		expect(options).not.toMatch(/domain/i);
		expect(source).not.toMatch(/cookies\.set\([^)]*domain/i);
	});
});
