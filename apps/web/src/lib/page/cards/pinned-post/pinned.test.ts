/**
 * The pinned post card: its `load` reads the profile's current `pinnedPost` through the page's
 * sources only, follows a repin, and never shows the latest post instead. The view's states.
 */
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { DepRecorder } from '@atmo-dev/kit/page';
import {
	DEFAULT_ALLOWED_ORIGINS,
	depRecorder,
	jsonResponse,
	memoryCache,
	sourceReader,
	withoutGlobalFetch
} from '@atmo-dev/kit/page-sources';
import { PAGE_HOST, type PageViewHost } from '../../context.ts';
import { toLeaf, type AnyNode } from '../../bridge/item.ts';
import { nodeFor } from '../live.svelte.ts';
import * as loads from '../loads.ts';
import { VIEWS } from '../views.ts';

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const uri = (did: string, key: string) => `at://${did}/app.bsky.feed.post/${key}`;
const post = (did: string, key: string, text: string) => ({
	uri: uri(did, key),
	cid: CID,
	author: { did, handle: did === DID ? 'alice.example.com' : 'bob.example.com' },
	record: { $type: 'app.bsky.feed.post', text, createdAt: '2026-12-01T00:00:00Z' },
	indexedAt: '2026-12-01T00:00:00Z'
});

/** A fake AppView: profiles with a pin (or none), posts that exist, and a log of every call. */
function appview(pins: Record<string, string | undefined>, posts: ReturnType<typeof post>[]) {
	const calls: string[] = [];
	const fetch = async (input: RequestInfo | URL) => {
		const url = new URL(String(input));
		calls.push(url.pathname.split('/').pop()!);
		if (url.pathname.endsWith('app.bsky.actor.getProfile')) {
			const actor = url.searchParams.get('actor')!;
			const pin = pins[actor];
			return jsonResponse({
				did: actor,
				handle: 'alice.example.com',
				...(pin ? { pinnedPost: { uri: pin, cid: CID } } : {})
			});
		}
		if (url.pathname.endsWith('app.bsky.feed.getPosts')) {
			const wanted = url.searchParams.getAll('uris');
			return jsonResponse({ posts: posts.filter((p) => wanted.includes(p.uri)) });
		}
		return jsonResponse({ error: 'NotFound' }, 404);
	};
	return { fetch: fetch as typeof globalThis.fetch, calls };
}

async function load(
	net: ReturnType<typeof appview>,
	settings: Record<string, unknown> = {},
	cache = memoryCache()
) {
	const deps = depRecorder();
	const sources = sourceReader({
		ownerDid: DID,
		fetch: net.fetch,
		allowedOrigins: DEFAULT_ALLOWED_ORIGINS,
		cache,
		deps: deps as DepRecorder
	});
	const node = nodeFor('pinnedPost', settings, DID);
	const { result, attempts } = await withoutGlobalFetch(() => loads.pinnedPost(node, sources));
	expect(attempts).toEqual([]);
	return { data: result, deps: deps.list().map(({ dep }) => dep) };
}

describe('load', () => {
	it('reads the pinned post of the profile, and depends on the profile record', async () => {
		const net = appview({ [DID]: uri(DID, 'pin1') }, [post(DID, 'pin1', 'Hello, pinned')]);
		const { data, deps } = await load(net);
		expect(data).toMatchObject({ state: 'pinned', post: { uri: uri(DID, 'pin1') } });
		expect(net.calls).toEqual(['app.bsky.actor.getProfile', 'app.bsky.feed.getPosts']);
		expect(deps).toContainEqual({
			kind: 'records',
			did: DID,
			collection: 'app.bsky.actor.profile',
			rkey: 'self'
		});
	});

	it('follows a repin on the next render, never the post it saw first', async () => {
		const posts = [post(DID, 'pin1', 'First'), post(DID, 'pin2', 'Second')];
		const first = await load(appview({ [DID]: uri(DID, 'pin1') }, posts));
		const second = await load(appview({ [DID]: uri(DID, 'pin2') }, posts));
		expect((first.data!.post as { uri: string }).uri).toBe(uri(DID, 'pin1'));
		expect((second.data!.post as { uri: string }).uri).toBe(uri(DID, 'pin2'));
	});

	it('is empty without a pin, and never falls back to the latest post', async () => {
		const net = appview({}, [post(DID, 'latest', 'Newest')]);
		const { data } = await load(net);
		expect(data).toEqual({ post: null, state: 'none' });
		expect(net.calls).toEqual(['app.bsky.actor.getProfile']);
	});

	it('says the pin is missing when the pinned post was deleted', async () => {
		const { data } = await load(appview({ [DID]: uri(DID, 'gone') }, []));
		expect(data).toEqual({ post: null, state: 'missing' });
	});

	it("ignores a pin that names another account's post", async () => {
		const net = appview({ [DID]: uri(OTHER, 'x') }, [post(OTHER, 'x', 'Not mine')]);
		expect((await load(net)).data).toEqual({ post: null, state: 'none' });
	});

	it("reads another chosen account's pin", async () => {
		const net = appview({ [OTHER]: uri(OTHER, 'p') }, [post(OTHER, 'p', 'Bob pinned')]);
		const { data } = await load(net, { did: OTHER });
		expect((data!.post as { uri: string }).uri).toBe(uri(OTHER, 'p'));
	});

	it('is undefined when the profile cannot be read', async () => {
		const net = {
			fetch: (async () => jsonResponse({ error: 'Down' }, 500)) as typeof fetch,
			calls: []
		};
		expect((await load(net)).data).toBeUndefined();
	});
});

describe('the node', () => {
	const ctx = { did: DID, todo: [], platformHex: () => undefined, detectPlatform: () => null };
	it('stores only a profile view with a profile link, and reads back as the pinned card', () => {
		const node = nodeFor('pinnedPost', {}, DID);
		expect(node.content).toEqual({ $type: 'page.atmo.content#view', input: 'main' });
		expect(JSON.stringify(node)).not.toContain('app.bsky.feed.post');
		expect(node.fallback).toMatchObject({ uri: `https://bsky.app/profile/${DID}` });
		expect(toLeaf(node as unknown as AnyNode, ctx)?.item.cardType).toBe('pinnedPost');
		const other = nodeFor('pinnedPost', { did: OTHER }, DID);
		expect(toLeaf(other as unknown as AnyNode, ctx)?.item.cardData).toMatchObject({ did: OTHER });
	});

	it('ignores an invalid account and keeps the owner', () => {
		const node = nodeFor('pinnedPost', { did: 'https://evil.example' }, DID);
		expect(JSON.stringify(node.inputs)).toContain('page.atmo.source#ownerDid');
		expect(JSON.stringify(node)).not.toContain('evil');
	});
});

describe('the view', () => {
	const host = (extra: Partial<PageViewHost> = {}): PageViewHost => ({
		did: DID,
		blobUrl: () => undefined,
		...extra
	});
	const draw = async (loaded: unknown, view = host(), settings = {}) => {
		const { result, attempts } = await withoutGlobalFetch(() =>
			render(VIEWS.pinnedPost, {
				props: {
					node: { id: 'n', kind: 'leaf' },
					data: { settings, loaded },
					live: undefined,
					editing: false
				} as never,
				context: new Map([[PAGE_HOST, view]])
			})
		);
		expect(attempts).toEqual([]);
		return result.body;
	};

	it('draws the pinned post', async () => {
		const html = await draw({ post: post(DID, 'p', 'Hello, pinned'), state: 'pinned' });
		expect(html).toContain('Hello, pinned');
	});

	it('guides the owner without a pin and stays quiet for visitors', async () => {
		const empty = { post: null, state: 'none' };
		expect(await draw(empty)).toContain('No pinned post');
		expect(await draw(empty)).not.toContain('Pin a post');
		const own = await draw(empty, host({ canEdit: () => true }));
		expect(own).toContain('Pin a post on Bluesky');
		const gone = await draw({ post: null, state: 'missing' }, host({ canEdit: () => true }));
		expect(gone).toContain('Pinned post unavailable');
	});

	it('says what it will show in a sandbox draft', async () => {
		const html = await draw(undefined, host({ did: 'did:example:atmo-guest' }));
		expect(html).toContain('Shows your pinned post after sign-in');
	});
});
