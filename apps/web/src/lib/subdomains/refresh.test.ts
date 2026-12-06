import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ dev: false }));
vi.mock('#lib/server/platform.ts', () => ({ getPlatform: () => ({ env: {} }) }));
vi.mock('#lib/contrail/index.ts', () => ({ contrail: {}, ensureInit: vi.fn() }));
vi.mock('#lib/atproto/methods.ts', () => ({ listRecords: vi.fn() }));
vi.mock('#lib/helpers/actor.ts', () => ({ getActor: async () => 'did:plc:me' }));

import { GET } from '../../routes/[[actor=actor]]/refresh/+server';

type Ev = Parameters<typeof GET>[0];
const ev = (site?: string) =>
	({
		params: {},
		locals: { did: 'did:plc:me' },
		request: new Request('https://atmo.page/me.test/refresh', {
			headers: site ? { 'sec-fetch-site': site } : {}
		})
	}) as unknown as Ev;

describe('GET /<actor>/refresh', () => {
	it.each(['same-site', 'cross-site'])(
		'refuses %s requests (e.g. from a subdomain page)',
		async (site) => {
			expect((await GET(ev(site))).status).toBe(403);
		}
	);
	it.each(['none', 'same-origin', undefined])('allows %s', async (site) => {
		// Passes the check and stops at the missing database.
		expect((await GET(ev(site))).status).toBe(503);
	});
});
