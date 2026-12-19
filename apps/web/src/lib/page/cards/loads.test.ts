/**
 * `load` of the staged card types (spec §3.2): each reads through `ctx.sources` only. The global
 * `fetch` throws while it runs (`withoutGlobalFetch`); the sources context answers from a fake
 * network; the reads it recorded are the type's deps snapshot.
 */
import { describe, expect, it } from 'vitest';
import type { DepRecorder, PageNode } from '@atmo-dev/kit/page';
import {
	DEFAULT_ALLOWED_ORIGINS,
	depRecorder,
	jsonResponse,
	memoryCache,
	sourceReader,
	withoutGlobalFetch
} from '@atmo-dev/kit/page-sources';
import { nodeFor } from './live.svelte.ts';
import * as loads from './loads.ts';

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const PDS = 'https://pds.example.com';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
/** The sources' clock: the fixtures' event (10 Dec) is still upcoming then. */
const NOW = '2026-12-07T12:00:00.000Z';

const post = (i: number) => ({
	uri: `at://${DID}/app.bsky.feed.post/3kpost${i}`,
	cid: CID,
	author: { did: DID, handle: 'alice.example.com' },
	record: { $type: 'app.bsky.feed.post', text: `post ${i}`, createdAt: '2026-12-01T00:00:00Z' },
	indexedAt: '2026-12-01T00:00:00Z'
});

const tealPlay = (collection: string, rkey: string, playedTime: string) => ({
	uri: `at://${DID}/${collection}/${rkey}`,
	cid: CID,
	value: {
		$type: collection,
		trackName: 'Song',
		artists: [{ artistName: 'Band' }],
		playedTime
	}
});
const MOVED = [
	tealPlay('fm.teal.feed.play', '3kmoved', '2026-12-01T00:00:00.000Z'),
	tealPlay('fm.teal.feed.play', '3knew', '2026-12-06T00:00:00Z')
];
/** What the account has under teal.fm's current name. */
let tealRecords = MOVED;

/** The fake network: PLC, the PDS, the AppView and api.atmo.tools. */
async function network(input: RequestInfo | URL): Promise<Response> {
	const url = new URL(String(input));
	const p = url.searchParams;
	if (url.hostname === 'plc.directory') {
		return jsonResponse({
			id: DID,
			alsoKnownAs: ['at://alice.example.com'],
			service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: PDS }]
		});
	}
	const method = url.pathname.split('/').pop();
	if (method === 'app.bsky.feed.getAuthorFeed') {
		return jsonResponse({ feed: [{ post: post(1) }, { post: post(2) }], cursor: 'c1' });
	}
	if (method === 'tools.atmo.api.getGithubRepository')
		return jsonResponse({ owner: 'Alice', name: 'repo', stars: 0, forks: 9 });
	if (method === 'tools.atmo.api.getNpmPackage')
		return jsonResponse({ name: p.get('name'), version: '1.0.0' });
	if (method === 'tools.atmo.api.getGithubProfile') {
		return jsonResponse({
			login: p.get('user'),
			url: `https://github.com/${p.get('user')}`,
			totalContributions: 3,
			weeks: [{ days: [{ date: '2026-12-01', count: 3, level: 2 }] }]
		});
	}
	if (
		method === 'com.atproto.repo.listRecords' &&
		p.get('collection') === 'site.standard.document'
	) {
		return jsonResponse({
			records: [1, 2].map((i) => ({
				uri: `at://${DID}/site.standard.document/3kdoc${i}`,
				cid: CID,
				value: {
					$type: 'site.standard.document',
					site: `at://${DID}/site.standard.publication/3kpub`,
					path: `/doc${i}`,
					title: `Doc ${i}`,
					publishedAt: `2026-11-0${i}T00:00:00.000Z`
				}
			}))
		});
	}
	if (
		method === 'com.atproto.repo.getRecord' &&
		p.get('collection') === 'site.standard.publication'
	) {
		return jsonResponse({
			uri: `at://${DID}/site.standard.publication/3kpub`,
			cid: CID,
			value: { $type: 'site.standard.publication', name: 'Blog', url: 'https://blog.example/' }
		});
	}
	if (method === 'app.bsky.feed.getPosts') return jsonResponse({ posts: [post(3)] });
	if (method === 'tools.atmo.api.getGithubContributors') {
		return jsonResponse({
			contributors: [
				{
					login: 'a',
					url: 'https://github.com/a',
					avatar: 'https://avatars.example/a',
					contributions: 3
				},
				{
					login: 'a',
					url: 'https://github.com/a',
					avatar: 'https://avatars.example/a',
					contributions: 3
				},
				{ login: 'b', url: 'https://github.com/b', contributions: 1 }
			]
		});
	}
	if (method === 'tools.atmo.api.getListenbrainzNowPlaying') {
		return jsonResponse({
			listen: { track: 'Now', artist: 'Band', playedAt: '2026-12-07T12:00:00.000Z' }
		});
	}
	if (method === 'tools.atmo.api.getRssFeed') {
		return jsonResponse({
			feed: { url: 'https://blog.example/feed.xml', title: 'Feed' },
			items: [{ title: 'Post', link: 'https://blog.example/p', date: '2026-12-01T00:00:00.000Z' }]
		});
	}
	if (method === 'tools.atmo.api.getListenbrainzRecentListens') {
		return jsonResponse({
			listens: [
				{
					track: 'Song',
					artist: 'Band',
					playedAt: '2026-12-01T00:00:00.000Z',
					coverArt: 'https://coverartarchive.org/release/12345678-1234-1234-1234-123456789012/front'
				}
			]
		});
	}
	if (method === 'place.stream.live.getSegments') {
		return jsonResponse({ segments: [{ record: { startTime: '2026-12-07T11:58:00.000Z' } }] });
	}
	if (method === 'app.bsky.feed.getPostThread') {
		const reply = (i: number, at: string) => ({
			$type: 'app.bsky.feed.defs#threadViewPost',
			post: { ...post(i), record: { ...post(i).record, createdAt: at } }
		});
		return jsonResponse({
			thread: {
				$type: 'app.bsky.feed.defs#threadViewPost',
				post: post(9),
				replies: [reply(1, '2026-12-01T00:00:00Z'), reply(2, '2026-12-02T00:00:00Z')]
			}
		});
	}
	const EVENT = {
		$type: 'community.lexicon.calendar.event',
		name: 'Meetup',
		mode: 'community.lexicon.calendar.event#inperson',
		status: 'community.lexicon.calendar.event#scheduled',
		startsAt: '2026-12-10T18:00:00.000Z',
		createdAt: '2026-12-01T00:00:00.000Z'
	};
	if (
		method === 'com.atproto.repo.getRecord' &&
		p.get('collection') === 'community.lexicon.calendar.event'
	) {
		return jsonResponse({
			uri: `at://${DID}/community.lexicon.calendar.event/3kev`,
			cid: CID,
			value: EVENT
		});
	}
	if (
		method === 'com.atproto.repo.listRecords' &&
		p.get('collection') === 'community.lexicon.calendar.event'
	) {
		return jsonResponse({
			records: [
				{ uri: `at://${DID}/community.lexicon.calendar.event/3kev`, cid: CID, value: EVENT }
			]
		});
	}
	const record = (collection: string, rkey: string, value: object) => ({
		uri: `at://${DID}/${collection}/${rkey}`,
		cid: CID,
		value: { $type: collection, ...value }
	});
	if (method === 'com.atproto.repo.listRecords' && p.get('collection') === 'dev.npmx.feed.like')
		return jsonResponse({
			records: ['@scope/pkg', '@scope/pkg', 'a', 'b', 'c', 'd', 'e', 'f'].map((name, i) =>
				record('dev.npmx.feed.like', `key${i}`, { subjectRef: `https://npmx.dev/package/${name}` })
			)
		});
	if (method === 'com.atproto.repo.listRecords' && p.get('collection') === 'fm.teal.feed.play')
		return jsonResponse({ records: tealRecords });
	if (
		method === 'com.atproto.repo.listRecords' &&
		p.get('collection') === 'fm.teal.alpha.feed.play'
	) {
		return jsonResponse({
			records: [
				// Written again under the new name when the account moved.
				tealPlay('fm.teal.alpha.feed.play', '3kmoved', '2026-12-01T00:00:00.000Z'),
				tealPlay('fm.teal.alpha.feed.play', '3kold', '2026-08-01T00:00:00.000Z')
			]
		});
	}
	if (
		method === 'com.atproto.repo.listRecords' &&
		p.get('collection') === 'io.zzstoatzz.status.record'
	) {
		return jsonResponse({
			records: [
				record('io.zzstoatzz.status.record', '3kst1', {
					emoji: '🐸',
					createdAt: '2026-12-01T00:00:00.000Z'
				})
			]
		});
	}
	if (method === 'com.atproto.repo.describeRepo') {
		return jsonResponse({
			handle: 'alice.example.com',
			did: DID,
			didDoc: {},
			collections: ['app.bsky.feed.post', 'site.standard.document'],
			handleIsCorrect: true
		});
	}
	return jsonResponse({ error: 'NotFound', message: 'not here' }, 404);
}

const short = (deps: ReturnType<typeof depRecorder>) =>
	deps.list().map(({ dep, status }) => {
		const text =
			dep.kind === 'records'
				? `records ${dep.did === DID ? 'self' : dep.did} ${dep.collection}${dep.rkey ? ` ${dep.rkey}` : ''}`
				: dep.kind === 'external'
					? `external ${dep.origin} ${dep.method}`
					: dep.kind;
		return status === 'ok' ? text : `${text} !`;
	});

async function load<T>(
	kind: string,
	settings: Record<string, unknown>,
	run: (node: PageNode, sources: ReturnType<typeof sourceReader>) => Promise<T>
) {
	const deps = depRecorder();
	const sources = sourceReader({
		ownerDid: DID,
		fetch: network as typeof fetch,
		allowedOrigins: DEFAULT_ALLOWED_ORIGINS,
		cache: memoryCache(),
		deps: deps as DepRecorder,
		now: () => new Date(NOW)
	});
	const node = nodeFor(kind, settings, DID);
	const { result, attempts } = await withoutGlobalFetch(() => run(node, sources));
	expect(attempts).toEqual([]);
	return { data: result, deps: short(deps) };
}

describe('load through sources only', () => {
	it('latestPost', async () => {
		const { data, deps } = await load('latestPost', {}, loads.latestPost);
		expect((data?.feed as { post: { uri: string } }[])[0].post.uri).toContain('3kpost1');
		expect(deps).toMatchInlineSnapshot(`
			[
			  "records self app.bsky.feed.post",
			  "records self app.bsky.feed.repost",
			]
		`);
	});

	it('blueskyFeed', async () => {
		const { data, deps } = await load('blueskyFeed', {}, loads.blueskyFeed);
		expect(data?.cursor).toBe('c1');
		expect(data?.feed).toHaveLength(2);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "records self app.bsky.feed.post",
			  "records self app.bsky.feed.repost",
			]
		`);
	});

	it('bounds registry reads, preserves scoped likes, absent counts and unenriched records', async () => {
		const { data } = await load('npmxLikes', {}, loads.npmxLikes);
		expect(data).toHaveLength(8);
		expect(data?.[6]).toMatchObject({ package: { version: '1.0.0', weeklyDownloads: undefined } });
		expect(data?.[7]).not.toHaveProperty('package');
		expect(loads.npmPackage('https://npmx.dev/package/@scope/pkg?tab=code')).toBe('@scope/pkg');
		expect(loads.npmPackage('https://npmx.dev/package/name/other')).toBeUndefined();
	});
	it('matches canonical repository names and keeps real zero counts', async () => {
		const { data } = await load(
			'githubContributors',
			{ owner: 'alice', repo: 'repo' },
			(_, sources) => loads.repository('alice', 'repo', sources)
		);
		expect(data).toMatchObject({ stars: 0, forks: 9 });
	});
	it('githubProfile', async () => {
		const { data, deps } = await load('githubProfile', { user: 'octo' }, loads.githubProfile);
		expect(data?.login).toBe('octo');
		expect(data?.contributionsCollection.contributionCalendar.weeks[0].contributionDays[0]).toEqual(
			{ date: '2026-12-01', contributionCount: 3, color: '#40c463' }
		);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "external https://api.atmo.tools tools.atmo.api.getGithubProfile",
			]
		`);
	});

	it('publicationList', async () => {
		const { data, deps } = await load('publicationList', {}, loads.publicationList);
		expect(data?.map((entry) => entry.href)).toEqual([
			'https://blog.example/doc2',
			'https://blog.example/doc1'
		]);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "records self #identity",
			  "records self site.standard.document",
			  "records self site.standard.publication 3kpub",
			]
		`);
	});

	it('atprotocollections', async () => {
		const { data, deps } = await load('atprotocollections', {}, loads.atprotocollections);
		expect(data).toEqual(['bsky.app', 'standard.site']);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "records self #collections",
			  "records self #identity",
			]
		`);
	});

	it('blueskyPost', async () => {
		const uri = `at://${DID}/app.bsky.feed.post/3kpost3`;
		const { data, deps } = await load('blueskyPost', { uri }, loads.blueskyPost);
		expect((data as { uri: string }).uri).toBe(uri);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "records self app.bsky.feed.post 3kpost3",
			]
		`);
	});

	it('recentTealFMPlays: current plays, filled up with those from before the rename', async () => {
		const { data, deps } = await load('recentTealFMPlays', {}, loads.tealPlays);
		expect(data?.map((play) => play.uri)).toEqual([
			`at://${DID}/fm.teal.feed.play/3knew`,
			`at://${DID}/fm.teal.feed.play/3kmoved`,
			`at://${DID}/fm.teal.alpha.feed.play/3kold`
		]);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "records self #identity",
			  "records self fm.teal.alpha.feed.play",
			  "records self fm.teal.feed.play",
			]
		`);
	});

	it('recentTealFMPlays: a full list does not read the alpha collection', async () => {
		tealRecords = Array.from({ length: 99 }, (_, i) =>
			tealPlay('fm.teal.feed.play', `3k${i}`, '2026-12-06T00:00:00Z')
		);
		try {
			const { data, deps } = await load('recentTealFMPlays', {}, loads.tealPlays);
			expect(data).toHaveLength(99);
			expect(deps).not.toContain('records self fm.teal.alpha.feed.play');
		} finally {
			tealRecords = MOVED;
		}
	});

	it('bufoStatus', async () => {
		const { data, deps } = await load('bufoStatus', {}, loads.bufoStatus);
		expect(data?.statuses.map((status) => status.emoji)).toEqual(['🐸']);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "records self #identity",
			  "records self io.zzstoatzz.status.record",
			]
		`);
	});

	it('rpgActor without a sprite is null', async () => {
		const { data, deps } = await load('rpgActor', {}, loads.rpgActor);
		expect(data).toBeNull();
		expect(deps).toMatchInlineSnapshot(`
			[
			  "records self #identity",
			  "records self actor.rpg.sprite self",
			]
		`);
	});

	it('event', async () => {
		const uri = `at://${DID}/community.lexicon.calendar.event/3kev`;
		const { data, deps } = await load('event', { uri }, loads.event);
		expect((data as { name: string }).name).toBe('Meetup');
		expect(deps).toMatchInlineSnapshot(`
			[
			  "records self #identity",
			  "records self community.lexicon.calendar.event 3kev",
			]
		`);
	});

	it('upcomingEvents', async () => {
		const { data, deps } = await load('upcomingEvents', {}, loads.upcomingEvents);
		expect(data?.events.map((event) => event.rkey)).toEqual(['3kev']);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "clock",
			  "records self #identity",
			  "records self community.lexicon.calendar.event",
			]
		`);
	});

	it('guestbook', async () => {
		const uri = `at://${DID}/app.bsky.feed.post/3kpost9`;
		const { data, deps } = await load('guestbook', { uri }, loads.guestbook);
		expect(data?.map((reply) => (reply as { post: { uri: string } }).post.uri)).toEqual([
			`at://${DID}/app.bsky.feed.post/3kpost2`,
			`at://${DID}/app.bsky.feed.post/3kpost1`
		]);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "backlinks",
			  "records self app.bsky.feed.post 3kpost9",
			]
		`);
	});

	it('isLive (live only): fetchJson on stream.place', async () => {
		const { data, deps } = await load('latestLivestream', {}, (_node, sources) =>
			loads.isLive(sources, Date.parse(NOW))
		);
		expect(data).toBe(true);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "external https://stream.place place.stream.live.getSegments",
			]
		`);
	});

	it('githubContributors', async () => {
		const { data, deps } = await load(
			'githubContributors',
			{ owner: 'o', repo: 'r' },
			loads.githubContributors
		);
		expect(data?.map((c) => c.username)).toEqual(['a', 'b']);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "external https://api.atmo.tools tools.atmo.api.getGithubContributors",
			]
		`);
	});

	it('listenbrainzRecentListens', async () => {
		const { data, deps } = await load(
			'listenbrainzRecentListens',
			{ username: 'u' },
			loads.listenbrainzRecentListens
		);
		expect(data?.[0].track_metadata.additional_info.release_mbid).toBe(
			'12345678-1234-1234-1234-123456789012'
		);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "external https://api.atmo.tools tools.atmo.api.getListenbrainzRecentListens",
			]
		`);
	});

	it('rssFeed', async () => {
		const { data, deps } = await load(
			'rssFeed',
			{ href: 'https://blog.example/feed.xml' },
			loads.rssFeed
		);
		expect(data?.map((entry) => entry.href)).toEqual(['https://blog.example/p']);
		expect(deps).toMatchInlineSnapshot(`
			[
			  "external https://api.atmo.tools tools.atmo.api.getRssFeed",
			]
		`);
	});

	it('listenbrainzNowPlaying (live only): fetchJson on api.atmo.tools', async () => {
		const { data, deps } = await load(
			'listenbrainzNowPlaying',
			{ username: 'u' },
			(_node, sources) => loads.listenbrainzNowPlaying(sources, 'u')
		);
		expect(data?.track_metadata.track_name).toBe('Now');
		expect(deps).toMatchInlineSnapshot(`
			[
			  "external https://api.atmo.tools tools.atmo.api.getListenbrainzNowPlaying",
			]
		`);
	});
});
