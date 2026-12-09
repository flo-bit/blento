/** Failure handling, sharing, caching, fallback and budgets, against a scripted `fetch`. */
import { describe, expect, it } from 'vitest';
import {
	memoryCache,
	requestCacheKey,
	resolveGenerated,
	resolveInputs,
	resolveSource
} from '../src/index.ts';
import type { CacheEntry, Input, ResolveContext, SourceCache } from '../src/index.ts';
import { json } from './replay.ts';

const OWNER = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const BSKY = 'https://public.api.bsky.app';
const MIRROR = 'https://appview.example.com';
const PDS = 'https://pds.example.com';
const profile = { did: OWNER, handle: 'alice.example.com' };
const didDoc = { id: OWNER, service: [{ id: '#atproto_pds', serviceEndpoint: PDS }] };

const query = (method: string, params: unknown, uri = BSKY) => ({
	$type: 'page.atmo.source#query',
	target: { $type: 'page.atmo.source#endpoint', uri },
	method,
	params
});
const getProfile = query('app.bsky.actor.getProfile', { actor: OWNER });

type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;

function server(handler: Handler) {
	const calls: string[] = [];
	const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		calls.push(String(input));
		return handler(new URL(String(input)), init);
	}) as typeof globalThis.fetch;
	return { fetch, calls };
}

const codes = (result: { diagnostics: { code: string }[] }) =>
	result.diagnostics.map((entry) => entry.code);

describe('failures', () => {
	it('inputs fail independently', async () => {
		const { fetch } = server((url) =>
			url.pathname.endsWith('getProfile') ? json(profile) : json({ error: 'Boom' }, 500)
		);
		const inputs = [
			{ name: 'profile', source: getProfile },
			{ name: 'feed', source: query('app.bsky.feed.getAuthorFeed', { actor: OWNER }) },
			{ name: 'other', source: { $type: 'com.example.source#sql', statement: 'select 1' } }
		] as unknown as Input[];
		const result = await resolveInputs(inputs, { ownerDid: OWNER, fetch });
		expect(result.profile.status).toBe('ok');
		expect(result.feed).toMatchObject({
			status: 'unavailable',
			diagnostics: [{ code: 'network', endpoint: BSKY }]
		});
		expect(codes(result.other)).toEqual(['unsupported']);
	});

	it('malformed declarations and parameters are refused before any request', async () => {
		const { fetch, calls } = server(() => json(profile));
		const ctx = { ownerDid: OWNER, fetch };
		const invalid = [
			query('app.bsky.actor.getProfile', {}),
			query('app.bsky.feed.getAuthorFeed', { actor: OWNER, limit: 1000 }),
			query('app.bsky.actor.getProfile', { actor: { $type: 'com.example#viewer' } }),
			query('app.bsky.actor.getProfile', { actor: { nested: true } }),
			query('app.bsky.actor.getProfile', 'actor'),
			{ $type: 'page.atmo.source#query', method: 'not an nsid', target: getProfile.target },
			{ $type: 'page.atmo.source#repoRecords' },
			{ $type: 'page.atmo.source#repoRecords', collection: 'a.b.c', repo: 'alice.example.com' },
			{ $type: 'page.atmo.content#recordRef' },
			// A handle is resolved (test/app.test.ts); something that is neither is refused.
			{ $type: 'page.atmo.content#recordRef', uri: 'at://alice_example/a.b.c/1' }
		];
		for (const source of invalid) {
			expect(codes(await resolveSource(source, ctx)), JSON.stringify(source)).toEqual(['invalid']);
		}
		const unsupported = [
			{ ...getProfile, target: { $type: 'com.example#relay' } },
			{ $type: 'page.atmo.source#sql' },
			{},
			null
		];
		for (const source of unsupported) {
			expect(codes(await resolveSource(source, ctx))).toEqual(['unsupported']);
		}
		expect(codes(await resolveSource(getProfile, { ownerDid: 'alice', fetch }))).toEqual([
			'invalid'
		]);
		expect(calls).toEqual([]);
	});

	it.each([
		'http://public.api.bsky.app',
		'https://localhost',
		'https://127.0.0.1',
		'https://[::1]',
		'https://10.0.0.8',
		'https://router.local',
		'https://db.internal',
		'https://user:pw@example.com',
		'https://example.com/xrpc/elsewhere',
		'https://example.com?x=1',
		'https://example.com:8443.',
		'https://example.com:8443',
		'https://127.0.0.1.nip.io',
		'https://app.10-0-0-1.sslip.io',
		'https://nip.io',
		'https://localtest.me',
		'https://foo.lvh.me',
		'https://169.254.169.254.example.com',
		'https://ip-10-0-0-1.example.com',
		'https://LOCALHOST.localdomain.local',
		'javascript:alert(1)'
	])('denies %s', async (uri) => {
		const { fetch, calls } = server(() => json(profile));
		const result = await resolveSource(query('app.bsky.actor.getProfile', { actor: OWNER }, uri), {
			ownerDid: OWNER,
			fetch
		});
		expect(codes(result)).toEqual(['denied']);
		expect(calls).toEqual([]);
	});

	it('denies origins outside allowedOrigins, and a PDS that is not public', async () => {
		const { fetch, calls } = server(() =>
			json({ id: OWNER, service: [{ id: '#atproto_pds', serviceEndpoint: 'http://10.0.0.1' }] })
		);
		const ctx = { ownerDid: OWNER, fetch, allowedOrigins: ['https://api.atmo.tools'] };
		expect(codes(await resolveSource(getProfile, ctx))).toEqual(['denied']);
		expect(calls).toEqual([]);
		const records = { $type: 'page.atmo.source#repoRecords', collection: 'a.b.c' };
		expect(codes(await resolveSource(records, ctx))).toEqual(['denied']);
		expect(calls).toHaveLength(1);
	});

	it('maps service answers to diagnostics', async () => {
		const answer = async (response: Response) => {
			const { fetch } = server(() => response);
			return codes(await resolveSource(getProfile, { ownerDid: OWNER, fetch }));
		};
		expect(await answer(json({ error: 'InvalidRequest' }, 400))).toEqual(['rejected']);
		expect(await answer(json({ error: 'UserNotFound' }, 404))).toEqual(['notFound']);
		expect(await answer(json({ error: 'RecordNotFound' }, 400))).toEqual(['notFound']);
		expect(await answer(json({}, 429))).toEqual(['rateLimited']);
		expect(await answer(json({}, 503))).toEqual(['network']);
		expect(await answer(new Response('<html>', { status: 200 }))).toEqual(['invalidResponse']);
		expect(await answer(json({ handle: 'no did' }))).toEqual(['invalidResponse']);
		// Redirects are not followed.
		expect(
			await answer(new Response(null, { status: 302, headers: { location: 'http://10.0.0.1' } }))
		).toEqual(['network']);
	});

	it('refuses a response over the size budget', async () => {
		const { fetch } = server(() => json({ ...profile, description: 'x'.repeat(5000) }));
		const result = await resolveSource(getProfile, {
			ownerDid: OWNER,
			fetch,
			budget: { maxResponseBytes: 1000 }
		});
		expect(codes(result)).toEqual(['invalidResponse']);
	});

	it('times out and aborts', async () => {
		const hang: Handler = (_url, init) =>
			new Promise((_resolve, reject) => {
				const signal = init!.signal!;
				if (signal.aborted) reject(signal.reason);
				signal.addEventListener('abort', () => reject(signal.reason));
			});
		const slow = await resolveSource(getProfile, {
			ownerDid: OWNER,
			fetch: server(hang).fetch,
			budget: { requestTimeoutMs: 20 }
		});
		expect(slow.diagnostics[0]).toMatchObject({
			code: 'network',
			message: 'The request timed out'
		});

		const controller = new AbortController();
		const pending = resolveSource(getProfile, {
			ownerDid: OWNER,
			fetch: server(hang).fetch,
			signal: controller.signal
		});
		controller.abort();
		expect(codes(await pending)).toEqual(['aborted']);
	});

	it('stops at the request budget', async () => {
		const { fetch, calls } = server(() => json(profile));
		const ctx: ResolveContext = { ownerDid: OWNER, fetch, budget: { maxRequests: 2 } };
		const ask = (actor: string) =>
			resolveSource(query('app.bsky.actor.getProfile', { actor }), ctx);
		expect((await ask('a.example.com')).status).toBe('ok');
		expect((await ask('b.example.com')).status).toBe('ok');
		expect(codes(await ask('c.example.com'))).toEqual(['budgetExceeded']);
		expect(calls).toHaveLength(2);
	});
});

describe('destinations', () => {
	const evilDoc = (endpoint: string) => () =>
		json({ id: OWNER, service: [{ id: '#atproto_pds', serviceEndpoint: endpoint }] });
	const records = { $type: 'page.atmo.source#repoRecords', collection: 'a.b.c' };
	const describeRepo = {
		$type: 'page.atmo.source#query',
		target: { $type: 'page.atmo.source#pds' },
		method: 'com.atproto.repo.describeRepo',
		params: { repo: OWNER }
	};
	const ref = { $type: 'page.atmo.content#recordRef', uri: `at://${OWNER}/a.b.c/self` };

	it('a listed origin may carry a port; an unlisted one may not', async () => {
		const { fetch, calls } = server(() => json(profile));
		const local = 'https://appview.example.com:8443';
		const source = query('app.bsky.actor.getProfile', { actor: OWNER }, local);
		expect(codes(await resolveSource(source, { ownerDid: OWNER, fetch }))).toEqual(['denied']);
		expect(calls).toEqual([]);
		const listed = await resolveSource(source, { ownerDid: OWNER, fetch, allowedOrigins: [local] });
		expect(listed).toMatchObject({ status: 'ok', endpoint: local });
	});

	it.each(['https://pds.example.com:8443', 'https://169.254.169.254.nip.io', 'https://10.0.0.1'])(
		'refuses the PDS %s from a DID document',
		async (endpoint) => {
			const { fetch, calls } = server(evilDoc(endpoint));
			const ctx = { ownerDid: OWNER, fetch };
			for (const source of [records, describeRepo, ref]) {
				expect(codes(await resolveSource(source, ctx))).toEqual(['denied']);
			}
			// Only the DID document was read, once.
			expect(calls).toEqual([`https://plc.directory/${OWNER}`]);
		}
	);

	it('restrictPds: allowedOrigins also limits #pds, #repoRecords and #recordRef', async () => {
		const handler: Handler = (url) =>
			url.hostname === 'plc.directory'
				? json(didDoc)
				: url.pathname.endsWith('listRecords')
					? json({ records: [] })
					: json({
							handle: 'a.example.com',
							did: OWNER,
							didDoc: {},
							collections: [],
							handleIsCorrect: true
						});
		const open = server(handler);
		const base = { ownerDid: OWNER, allowedOrigins: ['https://api.atmo.tools'] };
		// Without the option a repository may live anywhere public.
		expect((await resolveSource(records, { ...base, fetch: open.fetch })).status).toBe('ok');

		const closed = server(handler);
		const strict = { ...base, fetch: closed.fetch, restrictPds: true };
		for (const source of [records, describeRepo, ref]) {
			expect(codes(await resolveSource(source, strict))).toEqual(['denied']);
		}
		expect(closed.calls.every((url) => url.startsWith('https://plc.directory/'))).toBe(true);

		const listed = server(handler);
		const result = await resolveSource(records, {
			...strict,
			fetch: listed.fetch,
			allowedOrigins: [...base.allowedOrigins, PDS]
		});
		expect(result).toMatchObject({ status: 'ok', endpoint: PDS });
	});

	it('restrictPds also limits did:web hosts', async () => {
		const { fetch, calls } = server(() => json(didDoc));
		const source = { ...records, repo: 'did:web:evil.example.com' };
		const ctx = { ownerDid: OWNER, fetch, allowedOrigins: [PDS], restrictPds: true };
		expect(codes(await resolveSource(source, ctx))).toEqual(['denied']);
		expect(calls).toEqual([]);
	});
});

describe('sharing and caching', () => {
	it('a reader with a shorter maxAge does not get an older entry', async () => {
		const { fetch, calls } = server(() => json(profile));
		const cache = memoryCache();
		let time = Date.parse('2026-12-06T10:00:00Z');
		const ctx = (): ResolveContext => ({
			ownerDid: OWNER,
			fetch,
			cache,
			now: () => new Date(time)
		});
		// Another page stores the answer for a day.
		await resolveSource(getProfile, ctx(), { maxAge: 86_400 });
		time += 400_000;
		const short = await resolveSource(getProfile, ctx(), { maxAge: 300 });
		expect(short).toMatchObject({ cached: false, fetchedAt: new Date(time).toISOString() });
		expect(calls).toHaveLength(2);
		// The fresh entry now serves both.
		time += 100_000;
		expect(await resolveSource(getProfile, ctx(), { maxAge: 300 })).toMatchObject({ cached: true });
		expect(await resolveSource(getProfile, ctx(), { maxAge: 86_400 })).toMatchObject({
			cached: true
		});
		expect(calls).toHaveLength(2);
	});

	it('caps maxAge at one day', async () => {
		const { fetch, calls } = server(() => json(profile));
		const ttls: number[] = [];
		const entries = new Map<string, CacheEntry>();
		const cache: SourceCache = {
			get: (key) => entries.get(key),
			set: (key, entry, ttl) => {
				ttls.push(ttl);
				entries.set(key, entry);
			}
		};
		let time = Date.parse('2026-12-06T10:00:00Z');
		const ctx = (): ResolveContext => ({
			ownerDid: OWNER,
			fetch,
			cache,
			now: () => new Date(time)
		});
		const input = [
			{ name: 'main', source: getProfile, freshness: { maxAge: 315_360_000 } }
		] as never;
		await resolveInputs(input, ctx());
		expect(ttls).toEqual([86_400]);
		expect([...entries.values()][0].expiresAt).toBe(time + 86_400_000);
		time += 86_401_000;
		expect((await resolveInputs(input, ctx())).main).toMatchObject({ cached: false });
		expect(calls).toHaveLength(2);
	});

	it('minMaxAge keeps maxAge 0 from turning the cache off', async () => {
		const { fetch, calls } = server(() => json(profile));
		const cache = memoryCache();
		let time = Date.parse('2026-12-06T10:00:00Z');
		const ctx = (): ResolveContext => ({
			ownerDid: OWNER,
			fetch,
			cache,
			minMaxAge: 60,
			now: () => new Date(time)
		});
		const input = [{ name: 'main', source: getProfile, freshness: { maxAge: 0 } }] as never;
		await resolveInputs(input, ctx());
		time += 59_000;
		expect((await resolveInputs(input, ctx())).main).toMatchObject({ cached: true });
		expect(await resolveSource(getProfile, ctx(), { maxAge: 0 })).toMatchObject({ cached: true });
		expect(calls).toHaveLength(1);
		time += 2_000;
		expect((await resolveInputs(input, ctx())).main).toMatchObject({ cached: false });
		expect(calls).toHaveLength(2);
	});

	it('identical requests through one context are read once', async () => {
		const { fetch, calls } = server(() => json(profile));
		const ctx = { ownerDid: OWNER, fetch };
		const sameByContext = query('app.bsky.actor.getProfile', {
			actor: { $type: 'page.atmo.source#ownerDid' }
		});
		const results = await resolveInputs(
			[
				{ name: 'a', source: getProfile },
				{ name: 'b', source: sameByContext },
				{ name: 'c', source: getProfile }
			] as unknown as Input[],
			ctx
		);
		expect(calls).toHaveLength(1);
		expect(Object.values(results).map((result) => result.status)).toEqual(['ok', 'ok', 'ok']);
		// Afterwards the answer comes from the context's own memory cache.
		expect(await resolveSource(getProfile, ctx)).toMatchObject({ status: 'ok', cached: true });
		expect(calls).toHaveLength(1);
	});

	it('a repository needs one DID document for all its reads', async () => {
		const { fetch, calls } = server((url) =>
			url.hostname === 'plc.directory' ? json(didDoc) : json({ records: [] })
		);
		const collection = (name: string) => ({
			name,
			source: { $type: 'page.atmo.source#repoRecords', collection: `com.example.${name}` }
		});
		await resolveInputs([collection('a'), collection('b')] as unknown as Input[], {
			ownerDid: OWNER,
			fetch
		});
		expect(calls.filter((url) => url.includes('plc.directory'))).toHaveLength(1);
		expect(calls).toHaveLength(3);
	});

	it('uses the cache it is given, across contexts, until maxAge', async () => {
		const { fetch, calls } = server(() => json(profile));
		const store = new Map<string, string>();
		const ttls: number[] = [];
		// A string store with async access, like Workers KV.
		const cache: SourceCache = {
			get: async (key) => JSON.parse(store.get(key) ?? 'null') as CacheEntry | null,
			set: async (key, entry, ttl) => {
				ttls.push(ttl);
				store.set(key, JSON.stringify(entry));
			}
		};
		let time = Date.parse('2026-12-06T10:00:00Z');
		const ctx = (): ResolveContext => ({
			ownerDid: OWNER,
			fetch,
			cache,
			now: () => new Date(time)
		});
		const input = [{ name: 'main', source: getProfile, freshness: { maxAge: 60 } }] as never;

		const first = (await resolveInputs(input, ctx())).main;
		expect(first).toMatchObject({ cached: false, fetchedAt: '2026-12-06T10:00:00.000Z' });
		expect(ttls).toEqual([60]);

		time += 59_000;
		const second = (await resolveInputs(input, ctx())).main;
		expect(second).toMatchObject({ cached: true, fetchedAt: '2026-12-06T10:00:00.000Z' });
		expect(calls).toHaveLength(1);

		time += 2_000;
		expect((await resolveInputs(input, ctx())).main).toMatchObject({ cached: false });
		expect(calls).toHaveLength(2);

		// maxAge 0 neither reads nor writes the cache.
		await resolveSource(getProfile, ctx(), { maxAge: 0 });
		expect(calls).toHaveLength(3);
		expect(ttls).toHaveLength(2);
	});

	it('does not cache failures or invalid answers, and survives a broken cache', async () => {
		let body: unknown = { handle: 'no did' };
		const { fetch, calls } = server(() => json(body));
		const cache = memoryCache();
		const ctx = (): ResolveContext => ({ ownerDid: OWNER, fetch, cache });
		expect(codes(await resolveSource(getProfile, ctx()))).toEqual(['invalidResponse']);
		body = profile;
		expect((await resolveSource(getProfile, ctx())).status).toBe('ok');
		expect(calls).toHaveLength(2);

		const broken: SourceCache = {
			get: () => Promise.reject(new Error('kv down')),
			set: () => {
				throw new Error('kv down');
			}
		};
		const result = await resolveSource(getProfile, { ownerDid: OWNER, fetch, cache: broken });
		expect(result.status).toBe('ok');
	});

	it('long URLs get a short, stable cache key', async () => {
		const long = `${BSKY}/xrpc/app.bsky.actor.getProfiles?${'actors=did%3Aplc%3Aaaaaaaaaaaaaaaaaaaaaaaaa&'.repeat(25)}`;
		const key = await requestCacheKey(long);
		expect(key).toMatch(/^sources:1:sha256:[0-9a-f]{64}$/);
		expect(await requestCacheKey(long)).toBe(key);
		expect(await requestCacheKey(`${long}x`)).not.toBe(key);
	});

	it('a cached body that no longer validates is read again', async () => {
		const { fetch, calls } = server(() => json(profile));
		const cache = memoryCache();
		const key = await requestCacheKey(
			`${BSKY}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(OWNER)}`
		);
		cache.set(key, { data: { stale: true }, fetchedAt: '', expiresAt: Date.now() + 60_000 }, 60);
		const result = await resolveSource(getProfile, { ownerDid: OWNER, fetch, cache });
		expect(result).toMatchObject({ status: 'ok', cached: false });
		expect(calls).toHaveLength(1);
	});
});

describe('fallback origins', () => {
	const feed = query('app.bsky.feed.getAuthorFeed', { actor: OWNER, limit: 1 });
	const fallbackOrigins = { [BSKY]: [MIRROR] };
	const page = (cursor?: string) => json({ feed: [], ...(cursor ? { cursor } : {}) });

	it('tries the next origin after a service failure and reports it', async () => {
		for (const failure of [json({}, 503), json({}, 429)]) {
			const { fetch, calls } = server((url) => (url.origin === BSKY ? failure.clone() : page()));
			const result = await resolveSource(feed, { ownerDid: OWNER, fetch, fallbackOrigins });
			expect(result).toMatchObject({ status: 'ok', endpoint: MIRROR });
			expect(result.diagnostics).toHaveLength(1);
			expect(result.diagnostics[0].endpoint).toBe(BSKY);
			expect(calls.map((url) => new URL(url).origin)).toEqual([BSKY, MIRROR]);
		}
	});

	it('does not fall back without configuration', async () => {
		const { fetch, calls } = server(() => json({}, 503));
		const result = await resolveSource(feed, { ownerDid: OWNER, fetch });
		expect(codes(result)).toEqual(['network']);
		expect(calls).toHaveLength(1);
	});

	it('an empty success is an answer, not a failure', async () => {
		const { fetch, calls } = server(() => page());
		const result = await resolveSource(feed, { ownerDid: OWNER, fetch, fallbackOrigins });
		expect(result).toMatchObject({ status: 'ok', endpoint: BSKY, data: { feed: [] } });
		expect(calls).toHaveLength(1);
	});

	it('does not fall back on a refusal or an invalid answer', async () => {
		for (const answer of [json({ error: 'InvalidRequest' }, 400), json({ nope: true })]) {
			const { fetch, calls } = server(() => answer.clone());
			const result = await resolveSource(feed, { ownerDid: OWNER, fetch, fallbackOrigins });
			expect(result.status).toBe('unavailable');
			expect(calls).toHaveLength(1);
		}
	});

	it('bounds the attempts and reports each', async () => {
		const { fetch, calls } = server(() => json({}, 503));
		const many = { [BSKY]: ['https://a.example.com', 'https://b.example.com', MIRROR] };
		const result = await resolveSource(feed, { ownerDid: OWNER, fetch, fallbackOrigins: many });
		expect(calls).toHaveLength(3);
		expect(result.diagnostics.map((entry) => entry.endpoint)).toEqual([
			BSKY,
			'https://a.example.com',
			'https://b.example.com'
		]);
	});

	it('a cursor goes back to the origin that issued it, and nowhere else', async () => {
		const { fetch, calls } = server((url) =>
			url.origin === BSKY ? json({}, 503) : page(url.searchParams.get('cursor') ? undefined : 'm1')
		);
		const ctx = { ownerDid: OWNER, fetch, fallbackOrigins };
		const first = await resolveSource(feed, ctx);
		expect(first).toMatchObject({ endpoint: MIRROR, cursor: 'm1' });
		const next = await resolveSource(feed, ctx, { cursor: 'm1', endpoint: MIRROR });
		expect(next).toMatchObject({ status: 'ok', endpoint: MIRROR });
		expect(calls.at(-1)).toBe(
			`${MIRROR}/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(OWNER)}&cursor=m1&limit=1`
		);
		// The stored origin is down: its cursor is not replayed against the mirror.
		const before = calls.length;
		const stuck = await resolveSource(feed, ctx, { cursor: 'p1', endpoint: BSKY });
		expect(codes(stuck)).toEqual(['network']);
		expect(calls.slice(before).map((url) => new URL(url).origin)).toEqual([BSKY]);
		// An endpoint that is neither the stored one nor a configured fallback is refused.
		const foreign = await resolveSource(feed, ctx, {
			cursor: 'x',
			endpoint: 'https://evil.example'
		});
		expect(codes(foreign)).toEqual(['denied']);
	});
});

describe('#documents', () => {
	const SITE = `at://${OWNER}/site.standard.publication/self`;
	const document = (rkey: string, publishedAt?: string) => ({
		uri: `at://${OWNER}/site.standard.document/${rkey}`,
		cid: 'bafyreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku',
		value: { $type: 'site.standard.document', site: SITE, title: rkey, publishedAt }
	});
	const node = (collection: string) => ({
		inputs: [{ name: 'main', source: { $type: 'page.atmo.source#repoRecords', collection } }],
		generatedChildren: { input: 'main', binding: { $type: 'page.atmo.binding#documents' } }
	});

	it('sorts by instant across time zone offsets, undated last', async () => {
		const records = [
			document('noon-utc', '2026-03-01T12:00:00Z'),
			document('undated'),
			// 13:00 at +09:00 is 04:00 UTC: the oldest, though its string sorts highest.
			document('early-tokyo', '2026-03-01T13:00:00+09:00'),
			// 11:00 at -05:00 is 16:00 UTC: the newest, though its string sorts lowest.
			document('late-new-york', '2026-03-01T11:00:00-05:00')
		];
		const { fetch } = server((url) =>
			url.hostname === 'plc.directory' ? json(didDoc) : json({ records })
		);
		const result = await resolveGenerated(node('site.standard.document') as never, {
			ownerDid: OWNER,
			fetch
		});
		expect(result.items.map((item) => item.kind === 'record' && item.record.rkey)).toEqual([
			'late-new-york',
			'noon-utc',
			'early-tokyo',
			'undated'
		]);
	});

	it('refuses another collection without a request', async () => {
		const { fetch, calls } = server(() => json({ records: [] }));
		const result = await resolveGenerated(node('app.bsky.feed.post') as never, {
			ownerDid: OWNER,
			fetch
		});
		expect(result).toMatchObject({ status: 'unavailable', diagnostics: [{ code: 'invalid' }] });
		expect(calls).toEqual([]);
	});
});

describe('#items over a query with a cursor', () => {
	const TOOLS = 'https://api.atmo.tools';
	const people = (page: number, size: number) =>
		Array.from({ length: size }, (_, i) => ({
			login: `p${page}-${i}`,
			url: `https://github.com/p${page}-${i}`,
			contributions: 1
		}));
	/** Three pages of `size`, the last one short. */
	const github = (size: number) =>
		server((url) => {
			const page = Number(url.searchParams.get('cursor') ?? 1);
			return json({
				contributors: people(page, page === 3 ? 2 : size),
				...(page < 3 ? { cursor: String(page + 1) } : {})
			});
		});
	const node = (limit: number, maxItems?: number) => ({
		inputs: [
			{
				name: 'main',
				source: query(
					'tools.atmo.api.getGithubContributors',
					{ owner: 'o', repo: 'r', limit },
					TOOLS
				)
			}
		],
		generatedChildren: {
			input: 'main',
			binding: { $type: 'page.atmo.binding#items', path: 'contributors' },
			...(maxItems ? { maxItems } : {})
		}
	});
	const logins = (result: { items: { kind: string; value?: unknown }[] }) =>
		result.items.map((item) => (item.value as { login: string }).login);

	it('follows the cursor while maxItems is above the page limit', async () => {
		const { fetch, calls } = github(3);
		const result = await resolveGenerated(node(3, 100) as never, { ownerDid: OWNER, fetch });
		expect(result.status).toBe('ok');
		expect(result.items).toHaveLength(8);
		expect(logins(result).slice(2, 5)).toEqual(['p1-2', 'p2-0', 'p2-1']);
		expect(calls.map((url) => new URL(url).searchParams.get('cursor'))).toEqual([null, '2', '3']);
	});

	it('stops once it has maxItems and cuts there', async () => {
		const { fetch, calls } = github(3);
		const result = await resolveGenerated(node(3, 5) as never, { ownerDid: OWNER, fetch });
		expect(result.items).toHaveLength(5);
		expect(calls).toHaveLength(2);
	});

	it('reads one page without maxItems, or when the limit already covers it', async () => {
		for (const [limit, maxItems] of [
			[3, undefined],
			[3, 3]
		] as const) {
			const { fetch, calls } = github(3);
			const result = await resolveGenerated(node(limit, maxItems) as never, {
				ownerDid: OWNER,
				fetch
			});
			expect(result.items).toHaveLength(3);
			expect(calls).toHaveLength(1);
		}
	});

	it('stops at the page budget and says so', async () => {
		const { fetch, calls } = github(3);
		const result = await resolveGenerated(node(3, 100) as never, {
			ownerDid: OWNER,
			fetch,
			budget: { maxPages: 2 }
		});
		expect(result.items).toHaveLength(6);
		expect(result.status).toBe('partial');
		expect(codes(result)).toEqual(['budgetExceeded']);
		expect(calls).toHaveLength(2);
	});

	it('keeps the pages it has when a later page fails', async () => {
		const { fetch } = server((url) =>
			url.searchParams.get('cursor')
				? json({ error: 'UpstreamError' }, 502)
				: json({ contributors: people(1, 3), cursor: '2' })
		);
		const result = await resolveGenerated(node(3, 100) as never, { ownerDid: OWNER, fetch });
		expect(result.status).toBe('partial');
		expect(result.items).toHaveLength(3);
	});

	it('stops on a repeated cursor', async () => {
		const { fetch, calls } = server(() => json({ contributors: people(1, 3), cursor: 'same' }));
		const result = await resolveGenerated(node(3, 100) as never, { ownerDid: OWNER, fetch });
		expect(result.items).toHaveLength(6);
		expect(calls).toHaveLength(2);
	});

	it('pages from the cache on the next render', async () => {
		const cache = memoryCache();
		const first = github(3);
		await resolveGenerated(node(3, 100) as never, { ownerDid: OWNER, fetch: first.fetch, cache });
		const again = github(3);
		const result = await resolveGenerated(node(3, 100) as never, {
			ownerDid: OWNER,
			fetch: again.fetch,
			cache
		});
		expect(result.items).toHaveLength(8);
		expect(again.calls).toEqual([]);
	});
});
