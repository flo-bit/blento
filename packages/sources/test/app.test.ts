/** What an application needs on top of the lexicon: handles, records it already has, Workers KV. */
import { describe, expect, it } from 'vitest';
import { kvCache, resolveNode, resolveSource } from '../src/index.ts';
import type { CacheEntry, Input, KvLike, ResolveContext } from '../src/index.ts';
import { json } from './replay.ts';

const OWNER = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const BSKY = 'https://public.api.bsky.app';
const PDS = 'https://pds.example.com';
const didDoc = (id: string) => ({
	id,
	service: [{ id: '#atproto_pds', serviceEndpoint: PDS }]
});

function server(handler: (url: URL) => Response) {
	const calls: string[] = [];
	const fetch = (async (input: RequestInfo | URL) => {
		calls.push(String(input));
		return handler(new URL(String(input)));
	}) as typeof globalThis.fetch;
	return { fetch, calls };
}

const network = (url: URL) => {
	if (url.pathname.endsWith('com.atproto.identity.resolveHandle')) {
		const handle = url.searchParams.get('handle');
		return handle === 'bob.example.com'
			? json({ did: OTHER })
			: json({ error: 'InvalidRequest', message: 'Unable to resolve handle' }, 400);
	}
	if (url.hostname === 'plc.directory') return json(didDoc(url.pathname.slice(1)));
	if (url.pathname.endsWith('com.atproto.repo.getRecord')) {
		const repo = url.searchParams.get('repo');
		const rkey = url.searchParams.get('rkey');
		return json({
			uri: `at://${repo}/${url.searchParams.get('collection')}/${rkey}`,
			value: { text: `${repo} ${rkey}` }
		});
	}
	if (url.pathname.endsWith('app.bsky.feed.getPostThread')) {
		return json({
			thread: {
				$type: 'app.bsky.feed.defs#notFoundPost',
				uri: url.searchParams.get('uri'),
				notFound: true
			}
		});
	}
	if (url.pathname.endsWith('com.atproto.repo.listRecords')) {
		return json({ records: [] });
	}
	return json({ error: 'NotFound' }, 404);
};

describe('handles in AT URIs', () => {
	it('a recordRef with a handle reads the repository of its DID', async () => {
		const { fetch, calls } = server(network);
		const result = await resolveSource(
			{ $type: 'page.atmo.content#recordRef', uri: 'at://Bob.Example.com/com.example.thing/abc' },
			{ ownerDid: OWNER, fetch }
		);
		expect(result).toMatchObject({
			status: 'ok',
			data: { repo: OTHER, uri: `at://${OTHER}/com.example.thing/abc`, rkey: 'abc' }
		});
		expect(calls[0]).toBe(`${BSKY}/xrpc/com.atproto.identity.resolveHandle?handle=bob.example.com`);
	});

	it('query parameters that are AT URIs with a handle are sent with the DID', async () => {
		const { fetch, calls } = server(network);
		const result = await resolveSource(
			{
				$type: 'page.atmo.source#query',
				target: { $type: 'page.atmo.source#endpoint', uri: BSKY },
				method: 'app.bsky.feed.getPostThread',
				params: { uri: 'at://bob.example.com/app.bsky.feed.post/3k', depth: 1 }
			},
			{ ownerDid: OWNER, fetch }
		);
		expect(result.status).toBe('ok');
		expect(calls.at(-1)).toBe(
			`${BSKY}/xrpc/app.bsky.feed.getPostThread?depth=1&uri=${encodeURIComponent(`at://${OTHER}/app.bsky.feed.post/3k`)}`
		);
	});

	it('one handle is resolved once per context, and through the cache afterwards', async () => {
		const { fetch, calls } = server(network);
		const ctx: ResolveContext = { ownerDid: OWNER, fetch };
		const ref = (rkey: string) => ({
			$type: 'page.atmo.content#recordRef',
			uri: `at://bob.example.com/com.example.thing/${rkey}`
		});
		await Promise.all([resolveSource(ref('a'), ctx), resolveSource(ref('b'), ctx)]);
		expect(calls.filter((url) => url.includes('resolveHandle'))).toHaveLength(1);
	});

	it('an unknown handle is notFound; a malformed one is invalid; nothing else is asked', async () => {
		const { fetch, calls } = server(network);
		const ctx = { ownerDid: OWNER, fetch };
		const missing = await resolveSource(
			{ $type: 'page.atmo.content#recordRef', uri: 'at://nobody.example.com/a.b.c/x' },
			ctx
		);
		expect(missing).toMatchObject({ status: 'unavailable', diagnostics: [{ code: 'notFound' }] });
		const malformed = await resolveSource(
			{ $type: 'page.atmo.content#recordRef', uri: 'at://not_a_handle/a.b.c/x' },
			ctx
		);
		expect(malformed.diagnostics?.[0].code).toBe('invalid');
		expect(calls.every((url) => url.includes('resolveHandle'))).toBe(true);
	});

	it('uses the handle resolver the caller names', async () => {
		const { fetch, calls } = server(network);
		await resolveSource(
			{ $type: 'page.atmo.content#recordRef', uri: 'at://bob.example.com/a.b.c/x' },
			{ ownerDid: OWNER, fetch, handleResolver: 'https://resolver.example.com/' }
		);
		expect(calls[0]).toMatch(
			/^https:\/\/resolver\.example\.com\/xrpc\/com\.atproto\.identity\.resolveHandle/
		);
	});
});

describe('records the caller already has', () => {
	const records = [
		{ uri: `at://${OWNER}/com.example.post/3a`, value: { n: 1 } },
		{ uri: `at://${OWNER}/com.example.post/3c`, value: { n: 3 } },
		{ uri: `at://${OWNER}/com.example.post/3b`, value: { n: 2 } }
	];
	const known = { collections: [{ repo: OWNER, collection: 'com.example.post', records }] };

	it('#repoRecords answers from a handed-in collection, newest record key first, no request', async () => {
		const { fetch, calls } = server(network);
		const result = await resolveSource(
			{ $type: 'page.atmo.source#repoRecords', collection: 'com.example.post', limit: 2 },
			{ ownerDid: OWNER, fetch, known }
		);
		expect(result).toMatchObject({ status: 'ok', cached: true, validated: false });
		expect((result.data as { records: { rkey: string }[] }).records.map((r) => r.rkey)).toEqual([
			'3c',
			'3b'
		]);
		const oldest = await resolveSource(
			{
				$type: 'page.atmo.source#repoRecords',
				collection: 'com.example.post',
				order: 'rkeyAsc',
				limit: 1
			},
			{ ownerDid: OWNER, fetch, known }
		);
		expect((oldest.data as { records: { rkey: string }[] }).records[0].rkey).toBe('3a');
		expect(calls).toHaveLength(0);
	});

	it('#latestRecord, a recordRef and a routeRecord answer from it too', async () => {
		const { fetch, calls } = server(network);
		const ctx: ResolveContext = { ownerDid: OWNER, fetch, known, routeParams: { rkey: '3a' } };
		const latest = await resolveSource(
			{
				$type: 'page.atmo.content#recordRef',
				context: { $type: 'page.atmo.source#latestRecord', collection: 'com.example.post' }
			},
			ctx
		);
		expect(latest.data).toMatchObject({ rkey: '3c', value: { n: 3 } });
		const ref = await resolveSource(
			{ $type: 'page.atmo.content#recordRef', uri: `at://${OWNER}/com.example.post/3b` },
			ctx
		);
		expect(ref.data).toMatchObject({ rkey: '3b', value: { n: 2 } });
		const route = await resolveSource(
			{ $type: 'page.atmo.source#routeRecord', collection: 'com.example.post' },
			ctx
		);
		expect(route.data).toMatchObject({ rkey: '3a' });
		// Not in a complete collection: not found, without asking.
		const missing = await resolveSource(
			{ $type: 'page.atmo.content#recordRef', uri: `at://${OWNER}/com.example.post/3z` },
			ctx
		);
		expect(missing.diagnostics?.[0].code).toBe('notFound');
		expect(calls).toHaveLength(0);
	});

	it('single records are used for their URI only; other records are read', async () => {
		const { fetch, calls } = server(network);
		const ctx: ResolveContext = {
			ownerDid: OWNER,
			fetch,
			known: {
				records: [{ uri: `at://${OWNER}/app.bsky.actor.profile/self`, value: { displayName: 'A' } }]
			}
		};
		const held = await resolveSource(
			{ $type: 'page.atmo.content#recordRef', uri: `at://${OWNER}/app.bsky.actor.profile/self` },
			ctx
		);
		expect(held).toMatchObject({ status: 'ok', data: { value: { displayName: 'A' } } });
		expect(calls).toHaveLength(0);
		const other = await resolveSource(
			{ $type: 'page.atmo.content#recordRef', uri: `at://${OWNER}/com.example.post/1` },
			ctx
		);
		expect(other.status).toBe('ok');
		expect(calls.length).toBeGreaterThan(0);
	});

	it('a list node over a handed-in collection makes no request', async () => {
		const { fetch, calls } = server(network);
		const node = {
			inputs: [
				{
					name: 'main',
					source: { $type: 'page.atmo.source#repoRecords', collection: 'com.example.post' }
				}
			] as unknown as Input[],
			generatedChildren: {
				input: 'main',
				binding: { $type: 'page.atmo.binding#records' }
			}
		};
		const { generated } = await resolveNode(node as never, { ownerDid: OWNER, fetch, known });
		expect(generated?.items).toHaveLength(3);
		expect(calls).toHaveLength(0);
	});
});

describe('kvCache', () => {
	function kv() {
		const store = new Map<string, string>();
		const puts: { key: string; ttl?: number }[] = [];
		const namespace: KvLike = {
			get: async (key) => JSON.parse(store.get(key) ?? 'null'),
			put: async (key, value, options) => {
				puts.push({ key, ttl: options?.expirationTtl });
				store.set(key, value);
			}
		};
		return { namespace, puts, store };
	}
	const entry: CacheEntry = { data: { a: 1 }, fetchedAt: '2026-12-07T00:00:00.000Z', expiresAt: 1 };

	it('maps the lifetime to expirationTtl, at least 60 seconds, under a prefix', async () => {
		const { namespace, puts } = kv();
		const cache = kvCache(namespace, { prefix: 'src:' });
		await cache.set('k', entry, 5);
		await cache.set('l', entry, 300);
		expect(puts).toEqual([
			{ key: 'src:k', ttl: 60 },
			{ key: 'src:l', ttl: 300 }
		]);
		expect(await cache.get('k')).toEqual(entry);
		expect(await cache.get('missing')).toBeNull();
	});

	it('hands writes to waitUntil and swallows their failures', async () => {
		const waited: Promise<unknown>[] = [];
		const failing: KvLike = {
			get: async () => null,
			put: async () => {
				throw new Error('KV down');
			}
		};
		const cache = kvCache(failing, { waitUntil: (promise) => waited.push(promise) });
		expect(cache.set('k', entry, 60)).toBeUndefined();
		await expect(Promise.all(waited)).resolves.toBeDefined();
	});

	it('works as the resolver cache across contexts', async () => {
		const { namespace } = kv();
		const cache = kvCache(namespace);
		const { fetch, calls } = server(() => json({ did: OWNER, handle: 'a.example.com' }));
		const source = {
			$type: 'page.atmo.source#query',
			target: { $type: 'page.atmo.source#endpoint', uri: BSKY },
			method: 'app.bsky.actor.getProfile',
			params: { actor: OWNER }
		};
		await resolveSource(source, { ownerDid: OWNER, fetch, cache });
		const second = await resolveSource(source, { ownerDid: OWNER, fetch, cache });
		expect(second).toMatchObject({ status: 'ok', cached: true });
		expect(calls).toHaveLength(1);
	});
});
