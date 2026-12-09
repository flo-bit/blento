import { beforeEach, describe, expect, it, vi } from 'vitest';

const { resolveHandle, documents } = vi.hoisted(() => ({
	resolveHandle: vi.fn(),
	documents: new Map<string, { id: string; alsoKnownAs?: string[] }>()
}));
vi.mock('#lib/atproto/index.ts', () => ({ resolveHandle }));
vi.mock('../atproto/did-documents', () => ({
	getDidDocument: async (did: string) => {
		const doc = documents.get(did);
		if (!doc) throw new Error('no document');
		return doc;
	},
	claimedHandle: (doc: { alsoKnownAs?: string[] }) =>
		doc.alsoKnownAs
			?.find((alias) => alias.startsWith('at://'))
			?.slice(5)
			.toLowerCase()
}));
vi.mock('./moderation', () => ({ isDidBlocked: () => false }));
vi.mock('$app/env/public', () => ({ PUBLIC_HANDLE: 'blento.app', PUBLIC_SUBDOMAINS: '' }));

beforeEach(() => {
	vi.resetModules();
	resolveHandle.mockReset();
	documents.clear();
});
const request = new Request('https://blento.app/actor.test');

describe('bounded actor resolution caching', () => {
	it('coalesces simultaneous resolution and reuses successful handles', async () => {
		const { getActor } = await import('./actor');
		resolveHandle.mockResolvedValue('did:plc:test');
		const values = await Promise.all(
			Array.from({ length: 10 }, () =>
				getActor({ request, paramActor: 'actor.test', platform: undefined })
			)
		);
		expect(values).toEqual(Array(10).fill('did:plc:test'));
		expect(resolveHandle).toHaveBeenCalledTimes(1);
	});
	it('briefly caches definitive nonexistent handles', async () => {
		const { getActor } = await import('./actor');
		// Same module instance as actor.ts after resetModules, so its instanceof check holds.
		const { DidNotFoundError } = await import('@atcute/identity-resolver');
		resolveHandle.mockRejectedValue(new DidNotFoundError('missing.test'));
		for (let i = 0; i < 2; i++)
			expect(
				await getActor({ request, paramActor: 'missing.test', platform: undefined })
			).toBeUndefined();
		expect(resolveHandle).toHaveBeenCalledTimes(1);
	});
	it('does not cache transient errors as nonexistence', async () => {
		const { getActor } = await import('./actor');
		resolveHandle
			.mockRejectedValueOnce(new Error('network failure'))
			.mockResolvedValue('did:plc:available');
		await expect(
			getActor({ request, paramActor: 'actor.test', platform: undefined })
		).rejects.toThrow('network failure');
		expect(await getActor({ request, paramActor: 'actor.test', platform: undefined })).toBe(
			'did:plc:available'
		);
		expect(resolveHandle).toHaveBeenCalledTimes(2);
	});
	it('a forwarded custom host that is not a host name names no site', async () => {
		const { getActor } = await import('./actor');
		const kv = { get: vi.fn(async () => 'one.example') };
		const platform = { env: { CUSTOM_DOMAINS: kv } } as unknown as App.Platform;
		for (const host of ['did:did:plc:one', 'one.example:8080', 'a/b']) {
			const forwarded = new Request(request, { headers: { 'X-Custom-Domain': host } });
			expect(await getActor({ request: forwarded, platform })).toBeUndefined();
		}
		expect(kv.get).not.toHaveBeenCalled();
		expect(resolveHandle).not.toHaveBeenCalled();
	});
	it('preserves per-domain actor lookup and never resolves a supplied DID remotely', async () => {
		const { getActor } = await import('./actor');
		const kv = {
			get: vi.fn(async (domain: string) =>
				domain === 'one.example' ? 'did:plc:one' : 'did:plc:two'
			)
		};
		const platform = { env: { CUSTOM_DOMAINS: kv } } as unknown as App.Platform;
		for (const domain of ['one.example', 'two.example']) {
			const forwarded = new Request(request, { headers: { 'X-Custom-Domain': domain } });
			expect(await getActor({ request: forwarded, platform })).toBe(
				domain === 'one.example' ? 'did:plc:one' : 'did:plc:two'
			);
		}
		expect(await getActor({ request, paramActor: 'did:plc:test', platform: undefined })).toBe(
			'did:plc:test'
		);
		expect(resolveHandle).not.toHaveBeenCalled();
	});
});

describe('handles from the index', () => {
	/** A D1 stand-in that answers the identities lookup with `rows`. */
	const index = (rows: { did: string; resolved_at: number }[]) =>
		({
			env: {
				DB: {
					prepare: (sql: string) => ({
						bind: (handle: string) => ({
							all: async () => {
								expect(sql).toContain('FROM identities WHERE handle = ?');
								expect(handle).toBe('alice.test');
								return { results: rows };
							}
						})
					})
				}
			}
		}) as unknown as App.Platform;
	const alice = 'did:plc:alice';
	const resolve = async (platform: App.Platform) => {
		const { getActor } = await import('./actor');
		return getActor({ request, paramActor: 'Alice.test', platform });
	};

	it('uses a fresh row whose DID document still claims the handle, without DNS or HTTP', async () => {
		documents.set(alice, { id: alice, alsoKnownAs: ['at://alice.test'] });
		expect(await resolve(index([{ did: alice, resolved_at: Date.now() - 60_000 }]))).toBe(alice);
		expect(resolveHandle).not.toHaveBeenCalled();
	});
	it('falls back when the document no longer claims the handle (it moved)', async () => {
		documents.set(alice, { id: alice, alsoKnownAs: ['at://alice-new.test'] });
		resolveHandle.mockResolvedValue('did:plc:bob');
		expect(await resolve(index([{ did: alice, resolved_at: Date.now() }]))).toBe('did:plc:bob');
	});
	it('falls back for a row older than a day, two rows, no row, or no document', async () => {
		documents.set(alice, { id: alice, alsoKnownAs: ['at://alice.test'] });
		resolveHandle.mockResolvedValue('did:plc:network');
		const old = { did: alice, resolved_at: Date.now() - 25 * 3600_000 };
		const fresh = { did: alice, resolved_at: Date.now() };
		for (const rows of [[old], [fresh, { ...fresh, did: 'did:plc:other' }], []]) {
			vi.resetModules();
			expect(await resolve(index(rows))).toBe('did:plc:network');
		}
		documents.clear();
		vi.resetModules();
		expect(await resolve(index([fresh]))).toBe('did:plc:network');
		expect(resolveHandle).toHaveBeenCalledTimes(4);
	});
});
