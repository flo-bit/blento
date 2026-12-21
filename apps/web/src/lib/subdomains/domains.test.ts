import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canonicalHost, customHost, disconnectedCanonical, freeCanonical } from './domains.ts';
import { DELETE, GET, POST } from '../../routes/api/activate-domain/v3/+server.ts';
import { domainRequest, editCanonical } from '../page-editor/ui/domain-client.ts';

vi.mock('$app/env/public', () => ({
	PUBLIC_DOMAIN: 'https://atmo.page',
	PUBLIC_ATMO_WRITE: '1',
	PUBLIC_ATMO_WRITE_DIDS: undefined,
	PUBLIC_SUBDOMAIN_ROOT: 'atmo.page',
	PUBLIC_SUBDOMAINS: 'true'
}));
vi.mock('#lib/helpers/moderation.ts', () => ({ isDidBlocked: () => false }));
vi.mock('#lib/atmo/store/render.ts', () => ({ domainKey: (id: string) => `did:${id}` }));
vi.mock('#lib/atproto/methods.ts', () => ({ getClient: async () => ({}) }));
vi.mock('#lib/atmo/read.server.ts', () => ({ strictReader: () => ({ get: read }) }));
vi.mock('#lib/helpers/dns.ts', () => ({ verifyDomainDns: dns }));
vi.mock('#lib/server/platform.ts', () => ({
	getPlatform: () => ({ env: { CUSTOM_DOMAINS: kv, RENDER_QUEUE: { send } } })
}));
const { dns, read } = vi.hoisted(() => ({ dns: vi.fn(), read: vi.fn() }));
const did = 'did:plc:owner';
const other = 'did:plc:other';
const reverse = `did:${did}`;
const old = 'old.example';
const domain = 'new.example';
const keys = new Map<string, string>();
const send = vi.fn(async () => {});
let previousHost: string | undefined;
const kv = {
	getWithMetadata: vi.fn(async (key: string) => ({
		value: keys.get(key) ?? null,
		metadata: { previous: previousHost }
	})),
	get: vi.fn(async (key: string) => keys.get(key) ?? null),
	put: vi.fn(async (key: string, value: string, options?: { metadata: { previous: string } }) => {
		if (key === reverse) previousHost = options?.metadata.previous;
		keys.set(key, value);
	}),
	delete: vi.fn(async (key: string) => {
		keys.delete(key);
	})
};
const origin = 'https://atmo.page';
async function request(action: string, expected = did, data: object = {}, from = origin) {
	const method =
		action === 'status'
			? 'GET'
			: action === 'disconnect' || action === 'cleanup'
				? 'DELETE'
				: 'POST';
	const request = new Request(`${origin}/api/activate-domain/v3`, {
		method,
		headers: { origin: from, 'x-expected-did': expected },
		body: method === 'GET' ? undefined : JSON.stringify({ domain, previous: old, action, ...data })
	});
	const response = await { GET, POST, DELETE }[method]({
		request,
		locals: { did }
	} as unknown as Parameters<typeof GET>[0]);
	return {
		status: response.status,
		body: await response.json(),
		cache: response.headers.get('cache-control')
	};
}

beforeEach(() => {
	vi.clearAllMocks();
	keys.clear();
	previousHost = undefined;
	keys.set(reverse, old);
	keys.set(old, did);
	read.mockImplementation(async (collection: string) =>
		collection === 'page.atmo.site'
			? { uri: `at://${did}/page.atmo.site/self`, value: { canonicalUrl: `https://${domain}/` } }
			: null
	);
	dns.mockResolvedValue({ ok: true });
});

describe('v3 custom domains', () => {
	it('checks session for every action and origin for writes before reads or DNS', async () => {
		for (const action of ['status', 'verify', 'activate', 'disconnect']) {
			for (const expected of ['', other])
				expect((await request(action, expected)).status).toBe(409);
			if (action !== 'status')
				expect((await request(action, did, {}, 'https://a.atmo.page')).status).toBe(403);
		}
		expect(kv.get).not.toHaveBeenCalled();
		expect(read).not.toHaveBeenCalled();
		expect(dns).not.toHaveBeenCalled();
	});
	it('verifies without binding, rechecks DNS, switches and disconnects', async () => {
		expect(await request('status')).toMatchObject({
			body: { active: old, published: domain },
			cache: 'private, no-store'
		});
		expect((await request('verify')).status).toBe(200);
		expect(kv.put).not.toHaveBeenCalled();
		expect((await request('activate', did, { domain: ' HTTPS://New.Example./ ' })).status).toBe(
			200
		);
		expect(dns).toHaveBeenCalledTimes(2);
		expect(dns).toHaveBeenCalledWith(domain, 'blento-proxy.fly.dev');
		expect(keys).toEqual(
			new Map([
				[domain, did],
				[reverse, domain]
			])
		);
		expect(send).toHaveBeenCalledWith({ did, reason: 'domain', customDomains: [domain] });
		expect((await request('disconnect', did, { previous: domain })).status).toBe(200);
		expect(keys.size).toBe(0);
	});
	it('requires the exact published site and rejects stale changes', async () => {
		for (const record of [
			null,
			{ uri: `at://${other}/page.atmo.site/self`, value: { canonicalUrl: `https://${domain}` } },
			{ uri: `at://${did}/page.atmo.site/self`, value: { canonicalUrl: `https://${domain}/path` } }
		]) {
			read.mockResolvedValueOnce(record);
			expect((await request('activate')).status).toBe(409);
		}
		expect((await request('activate', did, { previous: null })).status).toBe(409);
		expect(kv.put).not.toHaveBeenCalled();
		expect(keys.get(old)).toBe(did);
	});
	it('never trusts a reverse key alone or removes a different owner', async () => {
		keys.set(old, other);
		keys.set(domain, other);
		expect((await request('status')).body.active).toBeNull();
		for (const action of ['verify', 'activate', 'disconnect'])
			expect((await request(action)).status).toBe(409);
		expect(kv.delete).not.toHaveBeenCalled();
		expect(kv.put).not.toHaveBeenCalled();
	});
	it('can verify before publication, but cannot activate yet', async () => {
		keys.clear();
		read.mockResolvedValue(null);
		expect((await request('verify', did, { previous: null })).status).toBe(200);
		expect((await request('activate', did, { previous: null })).status).toBe(409);
		expect(keys.size).toBe(0);
	});
	it('keeps the previous binding through DNS, PDS and KV failures', async () => {
		dns.mockResolvedValueOnce({ ok: false, error: 'Wrong target' });
		expect((await request('activate')).status).toBe(400);
		read.mockRejectedValueOnce(new Error());
		expect((await request('activate')).status).toBe(503);
		kv.put.mockRejectedValueOnce(new Error());
		expect((await request('activate')).status).toBe(503);
		kv.put
			.mockImplementationOnce(async (key, value) => {
				keys.set(key, value);
			})
			.mockRejectedValueOnce(new Error());
		expect((await request('activate')).status).toBe(503);
		expect(keys.get(old)).toBe(did);
		expect(keys.get(reverse)).toBe(old);
		expect((await request('activate')).status).toBe(200);
		expect(keys.has(old)).toBe(false);
	});
	it('finds a forward-only legacy publication and checks its owner before switching', async () => {
		keys.delete(reverse);
		read.mockImplementation(async (collection: string) => {
			if (collection === 'site.standard.publication') return { value: { url: `https://${old}` } };
			if (collection === 'page.atmo.site')
				return {
					uri: `at://${did}/page.atmo.site/self`,
					value: { canonicalUrl: `https://${domain}` }
				};
			return null;
		});
		expect((await request('status')).body.active).toBe(old);
		keys.set(old, other);
		expect((await request('status')).body.active).toBeNull();
		keys.set(old, did);
		expect((await request('activate')).status).toBe(200);
		expect(keys.has(old)).toBe(false);
	});
	it('recovers failed cleanup after reopening and never trusts a stale cleanup hint', async () => {
		kv.delete.mockRejectedValueOnce(new Error());
		expect((await request('activate')).body.remaining).toBe(old);
		expect((await request('status')).body).toMatchObject({ active: domain, remaining: old });
		expect((await request('disconnect', did, { previous: domain })).status).toBe(409);
		expect((await request('activate', did, { previous: domain })).status).toBe(409);
		keys.set(old, other);
		expect((await request('status')).body.remaining).toBeUndefined();
		expect((await request('cleanup', did, { previous: domain, domain: old })).status).toBe(409);
		expect(keys.get(old)).toBe(other);
		keys.set(old, did);
		expect((await request('disconnect', did, { domain: old })).status).toBe(409);
		expect((await request('cleanup', did, { domain: old, previous: domain })).status).toBe(200);
		expect(keys.get(reverse)).toBe(domain);
		expect((await request('status')).body.remaining).toBeUndefined();
	});
});

it('gives a recovery step after a network or gateway failure without hiding DNS errors', async () => {
	vi.stubGlobal(
		'fetch',
		vi
			.fn()
			.mockRejectedValueOnce(new TypeError('Failed to fetch'))
			.mockResolvedValueOnce(new Response('<html>Bad gateway</html>', { status: 502 }))
			.mockResolvedValueOnce(Response.json({ error: 'Wrong CNAME target.' }, { status: 400 }))
	);
	try {
		for (let i = 0; i < 2; i++)
			await expect(domainRequest(did, {})).rejects.toThrow('Reopen Domains and try again.');
		await expect(domainRequest(did, {})).rejects.toThrow('Wrong CNAME target.');
	} finally {
		vi.unstubAllGlobals();
	}
});

describe('draft addresses', () => {
	it('accepts normalized origins only, excluding service hosts', () => {
		expect(customHost(' Example.COM. ')).toBe('example.com');
		for (const invalid of [
			'https://x.test/path',
			'http://foo.test',
			'a.b.atmo.page',
			'atmo.page',
			'blento.app',
			'x.test:443',
			'a@b.test',
			'foo..test',
			'127.0.0.1',
			'//evil.test',
			42
		])
			expect(customHost(invalid)).toBeUndefined();
		expect(canonicalHost('example.com')).toBeUndefined();
	});
	it('preserves custom precedence, restores the free address, and deletes via editor edits', () => {
		const url = `https://${domain}`;
		expect(freeCanonical(url, 'mine')).toBeUndefined();
		expect(freeCanonical(url)).toBeUndefined();
		expect(freeCanonical('https://old.atmo.page', 'mine')).toBe('https://mine.atmo.page');
		expect(freeCanonical('https://mine.atmo.page')).toBeNull();
		expect(disconnectedCanonical(url, old)).toBeUndefined();
		expect(disconnectedCanonical(url, domain, 'mine')).toBe('https://mine.atmo.page');
		const doc = { site: { value: { canonicalUrl: url } } };
		const edit = vi.fn((change) => {
			change(doc);
			return true;
		});
		const ed = { doc, edit } as unknown as Parameters<typeof editCanonical>[0];
		editCanonical(ed, disconnectedCanonical(url, domain));
		expect(doc.site.value).not.toHaveProperty('canonicalUrl');
		editCanonical(ed, undefined);
		expect(edit).toHaveBeenCalledTimes(1);
	});
});
