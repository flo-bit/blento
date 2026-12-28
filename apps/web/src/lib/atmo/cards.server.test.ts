/**
 * The card adapters, end to end from a legacy card: `migrate()` maps it to a node, the adapter
 * resolves the node through `@blento/sources` against a scripted network, and the result has the
 * shape the card component reads.
 */
import { describe, expect, it, vi } from 'vitest';
import { migrate, type LegacyRecord } from '@blento/legacy-migrate';
import type { ResolveContext } from '@blento/sources';
import type { Item } from '#lib/types.ts';

vi.mock('$app/env/public', () => ({ PUBLIC_HANDLE_RESOLVER_URL: '' }));
vi.mock('#lib/atproto/settings.ts', () => ({
	BSKY_API_URL: 'https://public.api.bsky.app',
	PLC_URL: 'https://plc.directory',
	CDN_URL: 'https://cdn.bsky.app'
}));
vi.mock('#lib/atproto/methods.ts', () => ({
	getCDNImageBlobUrl: ({ did, blob }: { did: string; blob: { ref: { $link: string } } }) =>
		`https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${blob.ref.$link}@webp`
}));

const { loadCardData, hasAdapter, OLD_LOADERS } = await import('./cards.server.ts');
const { allowedOrigins, sourceContext } = await import('./sources.server.ts');

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const FRIEND = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const PDS = 'https://pds.example.com';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';

function card(cardType: string, cardData: object = {}): LegacyRecord {
	return {
		uri: `at://${DID}/app.blento.card/3m${cardType.toLowerCase().slice(0, 11).padEnd(11, 'a')}`,
		value: {
			$type: 'app.blento.card',
			id: cardType,
			cardType,
			cardData,
			x: 0,
			y: 0,
			w: 4,
			h: 4,
			mobileX: 0,
			mobileY: 0,
			mobileW: 8,
			mobileH: 8,
			version: 2,
			page: 'blento.self'
		}
	};
}

/** The node `migrate()` writes for one legacy card. */
function nodeOf(record: LegacyRecord) {
	const result = migrate({ did: DID, cards: [record] });
	const grid = (result!.pages[0].value as { sections: { children?: unknown[] }[] }).sections.find(
		(section) => section.children
	);
	return grid!.children![0] as never;
}

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const post = (n: number) => ({
	uri: `at://${DID}/app.bsky.feed.post/3k${n}`,
	cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
	author: { did: DID, handle: 'alice.example.com' },
	record: { $type: 'app.bsky.feed.post', text: `post ${n}`, createdAt: `2026-12-0${n}T00:00:00Z` },
	indexedAt: `2026-12-0${n}T00:00:00Z`
});

function network(routes: Record<string, unknown>) {
	const calls: string[] = [];
	const fetch = (async (input: RequestInfo | URL) => {
		const url = new URL(String(input));
		calls.push(url.href);
		if (url.hostname === 'plc.directory') {
			return json({
				id: url.pathname.slice(1),
				service: [{ id: '#atproto_pds', serviceEndpoint: PDS }]
			});
		}
		const key = Object.keys(routes).find((route) => url.href.includes(route));
		if (!key) return json({ error: 'NotFound' }, 404);
		const body = routes[key];
		return typeof body === 'function' ? json(body(url)) : json(body);
	}) as typeof globalThis.fetch;
	return { fetch, calls };
}

async function load(record: LegacyRecord, routes: Record<string, unknown>) {
	const { fetch, calls } = network(routes);
	const ctx: ResolveContext = { ...sourceContext({ did: DID }), fetch };
	const value = record.value as { cardType: string; cardData: Record<string, unknown> };
	const item = { id: 'x', cardType: value.cardType, cardData: value.cardData } as Item;
	const data = await loadCardData([{ item, node: nodeOf(record) }], { ctx, did: DID });
	return { data: data[value.cardType] as never, calls };
}

it('loads only the public display fields of a native Atmochi pet reference', async () => {
	const uri = `at://${DID}/dev.arigonzalez.atmochi.pet/self`;
	const { fetch, calls } = network({
		'com.atproto.repo.getRecord': {
			uri,
			cid: CID,
			value: { name: 'Pebble', inventory: ['chair'], diet: { hunger: 2 } }
		}
	});
	const ctx = { ...sourceContext({ did: DID }), fetch };
	const node = { id: 'pet', kind: 'leaf', content: { $type: 'page.atmo.content#recordRef', uri } };
	const item = { id: 'pet', cardType: 'atmochiPet', cardData: {} } as Item;
	expect(await loadCardData([{ item, node }], { ctx, did: DID })).toEqual({
		atmochiPet: { name: 'Pebble' }
	});
	expect(calls.some((url) => url.includes('collection=dev.arigonzalez.atmochi.pet'))).toBe(true);
});

it.each([false, true])(
	'keeps independently filtered Margin cards in both orders (reverse: %s)',
	async (reverse) => {
		const { fetch } = network({
			'com.atproto.repo.listRecords': (url: URL) => {
				const collection = url.searchParams.get('collection');
				return {
					records: [
						{
							uri: `at://${DID}/${collection}/story`,
							cid: CID,
							value: { $type: collection, createdAt: '2026-03-01T10:00:00Z' }
						}
					]
				};
			}
		});
		const ctx = { ...sourceContext({ did: DID }), fetch };
		const cards = ['bookmark', 'highlight'].map((kind) => {
			const item = { id: kind, cardType: 'margin', cardData: {} } as Item;
			const node = nodeOf(card('margin')) as { id: string; children: { id: string }[] };
			node.children = node.children.filter((child) =>
				JSON.stringify(child).includes(`at.margin.${kind}`)
			);
			expect(node.children).toHaveLength(1);
			return { item, node };
		});
		const data = await loadCardData(reverse ? cards.reverse() : cards, { ctx, did: DID });
		expect(data.margin).toMatchObject({
			bookmark: [{ type: 'bookmark' }],
			highlight: [{ type: 'highlight' }]
		});
	}
);

describe('sourceContext', () => {
	it('allows the AppView, tools.atmo, atmo.rsvp and stream.place, with a 60 s floor', () => {
		expect(allowedOrigins()).toEqual([
			'https://public.api.bsky.app',
			'https://api.atmo.tools',
			'https://atmo.rsvp',
			'https://stream.place'
		]);
		const ctx = sourceContext({ did: DID });
		expect(ctx).toMatchObject({ ownerDid: DID, minMaxAge: 60 });
		expect(ctx.restrictPds).toBeUndefined();
		// No KV in the environment: the package's per-context memory cache.
		expect(ctx.cache).toBeUndefined();
	});

	it('caches in USER_DATA_CACHE when it is bound', async () => {
		const puts: [string, number | undefined][] = [];
		const platform = {
			env: {
				USER_DATA_CACHE: {
					get: async () => null,
					put: async (key: string, _value: string, options?: { expirationTtl?: number }) => {
						puts.push([key, options?.expirationTtl]);
					}
				}
			}
		} as unknown as App.Platform;
		const ctx = sourceContext({ did: DID, platform });
		await ctx.cache!.set('sources:1:x', { data: 1, fetchedAt: '', expiresAt: 0 }, 5);
		expect(puts).toEqual([['sources:1:x', 60]]);
	});
});

describe('card adapters', () => {
	it('every adapted type is one the format maps, and the old loaders are named', () => {
		for (const type of OLD_LOADERS) expect(hasAdapter(type)).toBe(false);
		expect(hasAdapter('latestPost')).toBe(true);
	});

	it('latestPost: the feed, as getAuthorFeed returns it', async () => {
		const { data, calls } = await load(card('latestPost'), {
			'app.bsky.feed.getAuthorFeed': { feed: [{ post: post(1) }, { post: post(2) }] }
		});
		expect(data).toMatchObject({ feed: [{ post: { uri: post(1).uri } }] });
		expect(calls[0]).toContain(`actor=${encodeURIComponent(DID)}`);
	});

	it('blueskyFeed: keyed by the card handle, with the cursor', async () => {
		const { data, calls } = await load(card('blueskyFeed', { handle: 'bob.example.com' }), {
			'com.atproto.identity.resolveHandle': { did: FRIEND },
			'app.bsky.feed.getAuthorFeed': { feed: [{ post: post(1) }], cursor: 'next' }
		});
		expect(data).toMatchObject({ 'bob.example.com': { feed: [{}], cursor: 'next' } });
		expect(calls.at(-1)).toContain('actor=bob.example.com');
	});

	it('guestbook: direct replies, newest first, for an AT URI with a handle', async () => {
		const uri = 'at://alice.example.com/app.bsky.feed.post/3kroot';
		const reply = (n: number) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post: post(n) });
		const { data, calls } = await load(card('guestbook', { uri }), {
			'com.atproto.identity.resolveHandle': { did: DID },
			'app.bsky.feed.getPostThread': {
				thread: {
					$type: 'app.bsky.feed.defs#threadViewPost',
					post: post(1),
					replies: [
						reply(2),
						{
							$type: 'app.bsky.feed.defs#notFoundPost',
							uri: `at://${DID}/app.bsky.feed.post/3kgone`,
							notFound: true
						},
						reply(3)
					]
				}
			}
		});
		const replies = (data as Record<string, { post: { uri: string } }[]>)[uri];
		expect(replies.map((entry) => entry.post.uri)).toEqual([post(3).uri, post(2).uri]);
		// The handle was resolved before the AppView was asked.
		expect(calls.at(-1)).toContain(encodeURIComponent(`at://${DID}/`));
	});

	it('friends: on the old loader, so several Friends cards each keep their profiles', async () => {
		expect(hasAdapter('friends')).toBe(false);
		const { data, calls } = await load(card('friends', { friends: [FRIEND] }), {});
		expect(data).toBeUndefined();
		expect(calls).toHaveLength(0);
	});

	it('githubProfile: tools.atmo levels become the colours the graph knows', async () => {
		const { data, calls } = await load(card('githubProfile', { user: 'octo' }), {
			'tools.atmo.api.getGithubProfile': {
				login: 'octo',
				url: 'https://github.com/octo',
				totalContributions: 3,
				weeks: [{ days: [{ date: '2026-12-06', count: 3, level: 2 }] }]
			}
		});
		expect(calls[0]).toBe('https://api.atmo.tools/xrpc/tools.atmo.api.getGithubProfile?user=octo');
		expect((data as Record<string, unknown>).octo).toMatchObject({
			login: 'octo',
			contributionsCollection: {
				contributionCalendar: {
					totalContributions: 3,
					weeks: [{ contributionDays: [{ contributionCount: 3, color: '#40c463' }] }]
				}
			}
		});
	});

	it('githubContributors: keyed owner/repo, in the old field names', async () => {
		const { data } = await load(card('githubContributors', { owner: 'o', repo: 'r' }), {
			'tools.atmo.api.getGithubContributors': {
				contributors: [
					{ login: 'a', url: 'https://github.com/a', avatar: 'https://x/a.png', contributions: 9 }
				]
			}
		});
		expect(data).toEqual({
			'o/r': [{ username: 'a', avatarUrl: 'https://x/a.png', contributions: 9, anonymous: false }]
		});
	});

	it('githubContributors: every contributor, a page of 100 at a time, as blento.app showed', async () => {
		// 324 contributors (npmx.dev's repository), served 100 per page with a cursor.
		const page = (url: URL) => {
			const at = Number(url.searchParams.get('cursor') ?? 1);
			const size = at === 4 ? 24 : 100;
			return {
				contributors: Array.from({ length: size }, (_, i) => ({
					login: `u${(at - 1) * 100 + i}`,
					url: `https://github.com/u${(at - 1) * 100 + i}`,
					contributions: 1
				})),
				...(at < 4 ? { cursor: String(at + 1) } : {})
			};
		};
		const { data, calls } = await load(card('githubContributors', { owner: 'o', repo: 'r' }), {
			'tools.atmo.api.getGithubContributors': page
		});
		const list = (data as Record<string, { username: string }[]>)['o/r'];
		expect(list).toHaveLength(324);
		expect(list.at(-1)?.username).toBe('u323');
		expect(calls.map((url) => new URL(url).searchParams.get('limit'))).toEqual([
			'100',
			'100',
			'100',
			'100'
		]);
	});

	it('githubContributors: a login on two pages (cached at different times) is shown once', async () => {
		const person = (login: string, contributions: number) => ({
			login,
			url: `https://github.com/${login}`,
			contributions
		});
		// Page 1 cached before `b` moved up; page 2 cached after: `b` is on both pages.
		const pages: Record<string, unknown> = {
			'1': {
				contributors: [
					person('a', 9),
					person('b', 5),
					...Array.from({ length: 98 }, (_, i) => person(`x${i}`, 4))
				],
				cursor: '2'
			},
			'2': { contributors: [person('b', 6), person('c', 1)] }
		};
		const { data } = await load(card('githubContributors', { owner: 'o', repo: 'r' }), {
			'tools.atmo.api.getGithubContributors': (url: URL) =>
				pages[url.searchParams.get('cursor') ?? '1']
		});
		const list = (data as Record<string, { username: string; contributions: number }[]>)['o/r'];
		const names = list.map((entry) => entry.username);
		expect(new Set(names).size).toBe(names.length);
		expect(names.slice(0, 2)).toEqual(['a', 'b']);
		expect(names.at(-1)).toBe('c');
		expect(list).toHaveLength(101);
		expect(list[1].contributions).toBe(5);
	});

	it('ListenBrainz: listens in the ListenBrainz shape the cards read', async () => {
		const COVER = 'f1418001-7f1e-46af-bfdb-95faeded8841';
		const listen = {
			track: 'T',
			artist: 'A',
			release: 'R',
			// Often a release Cover Art Archive has no art for; the cover's release is used.
			releaseMbid: 'e96c2e7b-94fd-4fbe-9c44-1a27d8664825',
			coverArt: `https://coverartarchive.org/release/${COVER}/32916450708-250.jpg`,
			playedAt: '2026-12-07T00:00:00.000Z'
		};
		const recent = await load(card('listenbrainzRecentListens', { username: 'u' }), {
			'tools.atmo.api.getListenbrainzRecentListens': { listens: [listen] }
		});
		expect(recent.data).toEqual({
			'listenbrainzRecentListens:u': [
				{
					listened_at: Date.parse(listen.playedAt) / 1000,
					track_metadata: {
						artist_name: 'A',
						track_name: 'T',
						release_name: 'R',
						additional_info: { release_mbid: COVER }
					}
				}
			]
		});
		// Without cover art: no release, so the card shows its placeholder.
		const bare = await load(card('listenbrainzRecentListens', { username: 'v' }), {
			'tools.atmo.api.getListenbrainzRecentListens': {
				listens: [{ ...listen, coverArt: undefined }]
			}
		});
		expect(
			(bare.data as Record<string, { track_metadata: { additional_info: object } }[]>)[
				'listenbrainzRecentListens:v'
			][0].track_metadata.additional_info
		).toEqual({ release_mbid: undefined });
		// Now playing changes by the minute: the card asks in the browser, the page has none.
		const idle = await load(card('listenbrainzNowPlaying', { username: 'u' }), {
			'tools.atmo.api.getListenbrainzNowPlaying': {}
		});
		expect(idle.data).toBeUndefined();
		expect(idle.calls).toHaveLength(0);
	});

	it('rssFeed: items keyed by the normalised feed URL', async () => {
		const { data, calls } = await load(
			card('rssFeed', { href: 'https://example.com/feed.xml', itemCount: 2 }),
			{
				'tools.atmo.api.getRssFeed': {
					feed: { url: 'https://example.com/feed.xml' },
					items: [
						{ title: 'One', link: 'https://example.com/1', date: '2026-12-01T00:00:00.000Z' },
						{ title: 'Two', link: 'https://example.com/2', summary: 'S' }
					]
				}
			}
		);
		expect(calls[0]).toContain('limit=2');
		expect(data).toEqual({
			'https://example.com/feed.xml': [
				{ title: 'One', href: 'https://example.com/1', date: '2026-12-01T00:00:00.000Z' },
				{ title: 'Two', href: 'https://example.com/2', date: '', description: 'S' }
			]
		});
	});

	it('record lists: the records as listRecords gave them', async () => {
		const play = {
			uri: `at://${DID}/fm.teal.alpha.feed.play/3kp`,
			cid: CID,
			value: { trackName: 'x' }
		};
		const { data, calls } = await load(card('recentTealFMPlays'), {
			'collection=fm.teal.alpha.feed.play': { records: [play] }
		});
		expect(data).toEqual([play]);
		expect(calls.filter((url) => url.includes('listRecords'))).toHaveLength(1);
	});

	it('statusphere and upcomingEvents', async () => {
		const status = await load(card('statusphere', { mode: 'statusphere' }), {
			'collection=xyz.statusphere.status': {
				records: [
					{ uri: `at://${DID}/xyz.statusphere.status/3ks`, cid: CID, value: { status: '🙂' } }
				]
			}
		});
		expect(status.data).toMatchObject({ value: { status: '🙂' } });

		const later = new Date(Date.now() + 86_400_000).toISOString();
		const events = await load(card('upcomingEvents'), {
			'collection=community.lexicon.calendar.event': {
				records: [
					{
						uri: `at://${DID}/community.lexicon.calendar.event/3ke`,
						cid: CID,
						value: { name: 'Soon', startsAt: later, createdAt: later }
					},
					{
						uri: `at://${DID}/community.lexicon.calendar.event/3kd`,
						cid: CID,
						value: { name: 'Past', startsAt: '2020-01-01T00:00:00Z', createdAt: later }
					}
				]
			}
		});
		// Past events too, soonest first: the card drops what is over in the browser, so the page
		// is the same whenever it is rendered.
		expect(events.data).toEqual({
			events: [
				{ name: 'Past', startsAt: '2020-01-01T00:00:00Z', createdAt: later, rkey: '3kd' },
				{ name: 'Soon', startsAt: later, createdAt: later, rkey: '3ke' }
			]
		});
	});

	it('a source that is unavailable gives no data, so the card loads in the browser', async () => {
		const { data } = await load(card('githubProfile', { user: 'octo' }), {});
		expect(data).toBeUndefined();
	});
});

it("loads the profile's current pin for the published page, and nothing frozen", async () => {
	const { nodeFor } = await import('#lib/page/cards/live.svelte.ts');
	const pinned = (key: string) =>
		network({
			'app.bsky.actor.getProfile': {
				did: DID,
				handle: 'alice.example.com',
				pinnedPost: { uri: `at://${DID}/app.bsky.feed.post/3k${key}`, cid: CID }
			},
			'app.bsky.feed.getPosts': (url: URL) => ({
				posts: [post(Number(url.searchParams.get('uris')!.slice(-1)))]
			})
		});
	const node = { ...nodeFor('pinnedPost', {}, DID), id: 'pin' } as never;
	const item = { id: 'pin', cardType: 'pinnedPost', cardData: {} } as Item;
	for (const key of ['1', '2']) {
		const { fetch } = pinned(key);
		const ctx = { ...sourceContext({ did: DID }), fetch };
		const data = await loadCardData([{ item, node }], { ctx, did: DID });
		const value = (data.pinnedPost as Record<string, { post: { uri: string } }>)[DID];
		expect(value.post.uri).toBe(`at://${DID}/app.bsky.feed.post/3k${key}`);
	}
	const { fetch, calls } = network({
		'app.bsky.actor.getProfile': { did: DID, handle: 'alice.example.com' }
	});
	const ctx = { ...sourceContext({ did: DID }), fetch };
	const data = await loadCardData([{ item, node }], { ctx, did: DID });
	expect(data.pinnedPost).toEqual({ [DID]: { post: null, state: 'none' } });
	expect(calls.some((call) => call.includes('getAuthorFeed'))).toBe(false);
});
