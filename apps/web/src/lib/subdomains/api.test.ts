import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import type { D1Database } from '@cloudflare/workers-types';
import { sqliteD1 } from '../../test/d1';

const env = vi.hoisted(() => ({
	PUBLIC_SUBDOMAINS: 'true',
	PUBLIC_SUBDOMAIN_ROOT: 'atmo.page'
}));
vi.mock('$app/env/public', () => env);
let db: D1Database | undefined;
let sqlite: DatabaseSync;
vi.mock('#lib/server/platform.ts', () => ({
	getPlatform: () => ({ env: { SUBDOMAINS_DB: db } })
}));
vi.mock('#lib/helpers/moderation.ts', () => ({
	isDidBlocked: (did: string) => did === 'did:plc:blocked'
}));

import { DELETE, GET, POST } from '../../routes/api/subdomain/+server';

beforeEach(() => {
	env.PUBLIC_SUBDOMAINS = 'true';
	({ db, sqlite } = sqliteD1(new URL('../../../migrations/subdomains/', import.meta.url)));
});
afterEach(() => sqlite.close());

const ORIGIN = 'https://atmo.page';
type Ev = Parameters<typeof POST>[0];
function ev(did: string | null, method = 'GET', body?: unknown, origin: string | null = ORIGIN) {
	const url = new URL(`${ORIGIN}/api/subdomain`);
	if (method === 'GET' && typeof body === 'string') url.searchParams.set('name', body);
	const headers: Record<string, string> = { 'content-type': 'application/json' };
	if (origin) headers.origin = origin;
	const request = new Request(url, {
		method,
		headers,
		body: method === 'POST' ? JSON.stringify(body) : undefined
	});
	return { request, url, locals: { did } } as unknown as Ev;
}
const call = async (fn: (e: Ev) => Promise<Response>, e: Ev) => {
	const res = await fn(e);
	return { status: res.status, body: await res.json(), cache: res.headers.get('cache-control') };
};

describe('/api/subdomain', () => {
	it('claim, availability, rename and release for the signed-in account', async () => {
		expect((await call(GET, ev('did:plc:a'))).body).toEqual({});
		expect((await call(GET, ev('did:plc:a', 'GET', 'flo-bit'))).body).toEqual({ available: true });
		const claimed = await call(POST, ev('did:plc:a', 'POST', { name: 'flo-bit' }));
		expect(claimed).toMatchObject({
			status: 200,
			body: { name: 'flo-bit', url: 'https://flo-bit.atmo.page' },
			cache: 'private, no-store'
		});
		expect((await call(GET, ev('did:plc:b', 'GET', 'flo-bit'))).body).toEqual({
			available: false,
			error: 'Taken.'
		});
		expect((await call(POST, ev('did:plc:b', 'POST', { name: 'flo-bit' }))).status).toBe(409);
		const renamed = await call(POST, ev('did:plc:a', 'POST', { name: 'florian' }));
		expect(renamed.body).toMatchObject({ name: 'florian', previous: 'flo-bit' });
		expect((await call(DELETE, ev('did:plc:a', 'DELETE'))).body).toEqual({ previous: 'florian' });
		expect((await call(GET, ev('did:plc:a'))).body).toEqual({});
	});

	it('a first address offer cannot rename a site or claim under a different account', async () => {
		const firstFor = 'did:plc:a';
		const claim = (name: string, owner = firstFor) =>
			call(POST, ev(owner, 'POST', { name, firstFor }));
		expect((await claim('bluemoon', 'did:plc:b')).status).toBe(409);
		expect((await claim('bluemoon')).status).toBe(200);
		expect((await claim('bluemoon')).status).toBe(200);
		expect((await claim('greenmoon')).status).toBe(409);
		expect((await call(GET, ev(firstFor))).body.name).toBe('bluemoon');
		expect((await call(GET, ev('did:plc:b'))).body).toEqual({});
	});

	it('validates names', async () => {
		for (const name of ['www', 'A', '-x-', 'a.b', 42]) {
			const res = await call(POST, ev('did:plc:a', 'POST', { name }));
			expect(res.status).toBe(400);
		}
		expect((await call(GET, ev('did:plc:a', 'GET', 'admin'))).body).toEqual({
			available: false,
			error: 'This name is reserved.'
		});
	});

	it('requires sign-in, same origin, an unblocked account, the flag and the database', async () => {
		expect((await call(POST, ev(null, 'POST', { name: 'abc' }))).status).toBe(401);
		expect((await call(POST, ev('did:plc:a', 'POST', { name: 'abc' }, null))).status).toBe(403);
		expect(
			(await call(POST, ev('did:plc:a', 'POST', { name: 'abc' }, 'https://evil.atmo.page'))).status
		).toBe(403);
		expect((await call(DELETE, ev('did:plc:a', 'DELETE', undefined, null))).status).toBe(403);
		expect((await call(POST, ev('did:plc:blocked', 'POST', { name: 'abc' }))).status).toBe(403);
		env.PUBLIC_SUBDOMAINS = '';
		expect((await call(GET, ev('did:plc:a'))).status).toBe(404);
		env.PUBLIC_SUBDOMAINS = 'true';
		db = undefined;
		expect((await call(GET, ev('did:plc:a'))).status).toBe(503);
	});
});
