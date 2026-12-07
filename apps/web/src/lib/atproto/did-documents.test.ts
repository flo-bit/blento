import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestCacheKey as sourcesKey } from '@blento/sources';

vi.mock('$app/env/public', () => ({ PUBLIC_HANDLE_RESOLVER_URL: '' }));
vi.mock('./settings', () => ({ PLC_URL: 'https://plc.directory' }));
vi.mock('#lib/atproto/settings.ts', () => ({
	PLC_URL: 'https://plc.directory',
	BSKY_API_URL: 'https://public.api.bsky.app'
}));

const docs = await import('./did-documents');
const { sharedCache } = await import('#lib/atmo/sources.server.ts');

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const doc = (pds = 'https://pds.example.com') => ({
	id: DID,
	alsoKnownAs: ['at://Alice.example.com'],
	service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: pds }]
});

function kv() {
	const data = new Map<string, string>();
	return {
		data,
		get: vi.fn(async (key: string) => (data.has(key) ? JSON.parse(data.get(key)!) : null)),
		put: vi.fn(
			async (key: string, value: string, _options?: { expirationTtl?: number }) =>
				void data.set(key, value)
		)
	};
}

let fetch: ReturnType<typeof vi.fn>;
beforeEach(() => {
	docs.clearDidDocuments();
	fetch = vi.fn(async () => new Response(JSON.stringify(doc())));
	vi.stubGlobal('fetch', fetch);
});
afterEach(() => {
	vi.unstubAllGlobals();
	docs.useDidDocumentStore(() => ({}));
});

describe('DID documents', () => {
	it('uses the same cache key as @blento/sources', async () => {
		for (const url of [`https://plc.directory/${DID}`, `https://x.example/${'a'.repeat(300)}`]) {
			expect(await docs.requestCacheKey(url)).toBe(await sourcesKey(url));
		}
	});

	it('resolves a DID once: concurrent callers share the request, later ones the memory', async () => {
		const results = await Promise.all(Array.from({ length: 5 }, () => docs.getDidDocument(DID)));
		expect(results.map(docs.pdsOf)).toEqual(Array(5).fill('https://pds.example.com'));
		await docs.getDidDocument(DID);
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(docs.claimedHandle(results[0])).toBe('alice.example.com');
	});

	it('stores in KV and serves another isolate from it', async () => {
		const store = kv();
		docs.useDidDocumentStore(() => ({ kv: store }));
		await docs.getDidDocument(DID);
		expect([...store.data.keys()]).toEqual([`sources:1:https://plc.directory/${DID}`]);
		expect(store.put.mock.calls[0][2]).toEqual({ expirationTtl: 3600 });
		docs.clearDidDocuments(); // a new isolate
		await docs.getDidDocument(DID);
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it('ignores an expired entry and does not cache failures', async () => {
		const store = kv();
		docs.useDidDocumentStore(() => ({ kv: store }));
		const old = Date.now() - 2 * 3600_000;
		store.data.set(
			`sources:1:https://plc.directory/${DID}`,
			JSON.stringify({
				data: doc('https://old.example'),
				fetchedAt: new Date(old).toISOString(),
				expiresAt: old + 3600_000
			})
		);
		expect(docs.pdsOf(await docs.getDidDocument(DID))).toBe('https://pds.example.com');
		docs.clearDidDocuments();
		store.data.clear();
		fetch.mockResolvedValueOnce(new Response('{}', { status: 502 }));
		await expect(docs.getDidDocument(DID)).rejects.toThrow();
		expect(docs.pdsOf(await docs.getDidDocument(DID))).toBe('https://pds.example.com');
	});

	it('a 404 is a missing document; a document for another DID is refused', async () => {
		fetch.mockResolvedValueOnce(new Response('', { status: 404 }));
		await expect(docs.getDidDocument(DID)).rejects.toMatchObject({ notFound: true });
		fetch.mockResolvedValueOnce(new Response(JSON.stringify({ ...doc(), id: 'did:plc:other' })));
		await expect(docs.getDidDocument(DID)).rejects.toThrow('Invalid DID document');
	});

	it('shares documents with the sources context in both directions', async () => {
		const backing = new Map<string, unknown>();
		const cache = sharedCache({
			get: (key) => backing.get(key) as never,
			set: (key, entry) => void backing.set(key, entry)
		})!;
		const key = `sources:1:https://plc.directory/${DID}`;
		// Resolved by a legacy read: the sources context finds it without KV.
		await docs.getDidDocument(DID);
		expect(await cache.get(key)).toMatchObject({ data: { id: DID } });
		// Resolved by the sources context: the legacy read finds it without a request.
		docs.clearDidDocuments();
		const entry = { data: doc(), fetchedAt: new Date().toISOString(), expiresAt: Date.now() + 1e6 };
		await cache.set(key, entry, 3600);
		await docs.getDidDocument(DID);
		expect(fetch).toHaveBeenCalledTimes(1);
		// Other keys pass straight through.
		await cache.set('sources:1:https://public.api.bsky.app/xrpc/x', entry, 60);
		expect(backing.has('sources:1:https://public.api.bsky.app/xrpc/x')).toBe(true);
	});

	it('builds did:web URLs as the resolver it replaces did', () => {
		expect(docs.documentUrl('did:web:example.com')).toBe(
			'https://example.com/.well-known/did.json'
		);
		expect(docs.documentUrl('did:web:example.com:u:bob')).toBe(
			'https://example.com/u/bob/did.json'
		);
		expect(docs.documentUrl('did:key:z6Mk')).toBeUndefined();
	});
});
