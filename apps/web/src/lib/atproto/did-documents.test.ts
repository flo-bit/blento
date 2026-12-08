import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/public', () => ({ PUBLIC_HANDLE_RESOLVER_URL: '' }));
vi.mock('./settings', () => ({ PLC_URL: 'https://plc.directory' }));
vi.mock('#lib/atproto/settings.ts', () => ({
	PLC_URL: 'https://plc.directory',
	BSKY_API_URL: 'https://public.api.bsky.app'
}));

const docs = await import('./did-documents');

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
	it('keys entries by document URL, hashing long ones', async () => {
		expect(await docs.requestCacheKey(`https://plc.directory/${DID}`)).toBe(
			`sources:1:https://plc.directory/${DID}`
		);
		expect(await docs.requestCacheKey(`https://x.example/${'a'.repeat(300)}`)).toMatch(
			/^sources:1:sha256:[0-9a-f]{64}$/
		);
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

	it('builds did:web URLs, and refuses ports, encodings, addresses and localhost', () => {
		expect(docs.documentUrl('did:web:example.com')).toBe(
			'https://example.com/.well-known/did.json'
		);
		expect(docs.documentUrl('did:web:example.com:u:bob')).toBe(
			'https://example.com/u/bob/did.json'
		);
		for (const did of [
			'did:key:z6Mk',
			'did:web:localhost',
			'did:web:example.com%3A8080',
			'did:web:127.0.0.1',
			'did:web:example.com:a%2Fb'
		]) {
			expect(docs.documentUrl(did)).toBeUndefined();
		}
	});

	describe('a hostile did:web', () => {
		const WEB = 'did:web:evil.example';
		const big = () => ({ id: WEB, padding: 'x'.repeat(40 * 1024), service: doc().service });

		it('refuses a document over 20 KB by its content-length, without reading it', async () => {
			const cancel = vi.fn();
			const body = new ReadableStream({ pull: () => {}, cancel });
			fetch.mockResolvedValueOnce(
				new Response(body, { headers: { 'content-length': String(50_000_000) } })
			);
			await expect(docs.getDidDocument(WEB)).rejects.toThrow('larger than 20480 bytes');
			expect(cancel).toHaveBeenCalled();
		});

		it('stops reading a streamed document past 20 KB, and caches nothing', async () => {
			let sent = 0;
			const chunk = new TextEncoder().encode('x'.repeat(4096));
			const body = new ReadableStream<Uint8Array>({
				pull(controller) {
					sent++;
					controller.enqueue(chunk); // endless
				}
			});
			const store = kv();
			docs.useDidDocumentStore(() => ({ kv: store }));
			fetch.mockResolvedValueOnce(new Response(body));
			await expect(docs.getDidDocument(WEB)).rejects.toThrow('larger than 20480 bytes');
			expect(sent).toBeLessThan(10);
			expect(store.put).not.toHaveBeenCalled();
			// Not cached: the next read asks again.
			fetch.mockResolvedValueOnce(new Response(JSON.stringify({ ...doc(), id: WEB })));
			expect(docs.pdsOf(await docs.getDidDocument(WEB))).toBe('https://pds.example.com');
		});

		it('gives up on a document that trickles in slower than the deadline', async () => {
			const body = new ReadableStream<Uint8Array>({
				start(controller) {
					controller.enqueue(new TextEncoder().encode('{"id":'));
					// …and never another byte.
				}
			});
			const deadline = new AbortController();
			const read = docs.readLimited(new Response(body), docs.MAX_DOCUMENT_BYTES, deadline.signal);
			setTimeout(() => deadline.abort(), 20);
			await expect(read).rejects.toThrow('timed out');
		});

		it('reads a document with a deadline', async () => {
			await docs.getDidDocument(DID);
			const init = fetch.mock.calls[0][1] as RequestInit;
			expect(init.signal).toBeInstanceOf(AbortSignal);
			expect(init.redirect).toBe('manual');
		});

		it('keeps no large entry from KV or another reader either', async () => {
			const store = kv();
			docs.useDidDocumentStore(() => ({ kv: store }));
			const url = docs.documentUrl(WEB)!;
			const entry = {
				data: big(),
				fetchedAt: new Date().toISOString(),
				expiresAt: Date.now() + 1e6
			};
			store.data.set(await docs.requestCacheKey(url), JSON.stringify(entry));
			expect(await docs.cachedDocument(url)).toBeUndefined();
			docs.rememberDocument(url, entry);
			expect(await docs.cachedDocument(url, false)).toBeUndefined();
		});
	});
});
