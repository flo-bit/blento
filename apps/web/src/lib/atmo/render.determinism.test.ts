/**
 * The same records and network answers render the same bytes, however the loads interleave, at
 * whatever time and for whoever asks (planning/page-cache.md §7.7): a fixture site goes through
 * `loadView` and SSR several times, with every network answer delayed at random, the clock set to
 * different days and a different visitor signed in each time, and both the page and its data
 * (what SvelteKit serializes into the HTML) must be identical. The fixture has the cards whose
 * output used to depend on the time: relative times (posts, plays), upcoming events, a status
 * that expires, a livestream's live state, now playing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { migrate, type LegacyRecord } from '@blento/legacy-migrate';

// The page state a render sees: a visitor who is signed in has `authDid` set on the editor only;
// these tests set it anyway, to show the view does not read it.
const state = vi.hoisted(() => ({
	page: {
		data: {} as Record<string, unknown>,
		url: new URL('https://atmo.page/p/alice.example.com'),
		params: {}
	}
}));
vi.mock('$app/state', () => state);

const { loadView } = await import('./view.server.ts');
const { default: Site } = await import('./view/Site.svelte');
const { clearDidDocuments } = await import('#lib/atproto/did-documents.ts');

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const FRIENDS = ['did:plc:bbbbbbbbbbbbbbbbbbbbbbbb', 'did:plc:cccccccccccccccccccccccc'];
const PDS = 'https://pds.example.com';
const PUBLICATION = `at://${DID}/site.standard.publication/3kpub`;

let n = 0;
function card(cardType: string, cardData: object = {}): LegacyRecord {
	n++;
	return {
		uri: `at://${DID}/app.blento.card/3kcard${String(n).padStart(7, 'a')}`,
		value: {
			$type: 'app.blento.card',
			id: `c${n}`,
			cardType,
			cardData,
			...{ x: (n % 2) * 4, y: n * 4, w: 4, h: 4, mobileX: 0, mobileY: n * 8, mobileW: 8 },
			mobileH: 8,
			version: 2,
			page: 'blento.self',
			updatedAt: '2026-12-01T00:00:00.000Z'
		}
	};
}

const cards = [
	card('text', { text: 'Hello' }),
	card('latestPost'),
	card('githubProfile', { user: 'octo' }),
	card('publicationList'),
	card('friends', { friends: FRIENDS }),
	card('link', { href: 'https://example.com', title: 'Example' }),
	card('upcomingEvents'),
	card('bufoStatus'),
	card('latestLivestream'),
	card('listenbrainzNowPlaying', { username: 'alice' }),
	card('recentTealFMPlays')
];

const EVENTS = [
	['past', '2026-11-01T18:00:00.000Z'],
	['next', '2026-12-10T18:00:00.000Z'],
	['later', '2027-01-15T18:00:00.000Z']
] as const;

const post = (i: number) => ({
	uri: `at://${DID}/app.bsky.feed.post/3kpost${i}`,
	cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
	author: { did: DID, handle: 'alice.example.com' },
	record: { $type: 'app.bsky.feed.post', text: `post ${i}`, createdAt: '2026-12-01T00:00:00Z' },
	indexedAt: '2026-12-01T00:00:00Z'
});

const profile = (did: string, i = 0) => ({
	did,
	handle: did === DID ? 'alice.example.com' : `friend${i}.example.com`,
	displayName: did === DID ? 'Alice' : `Friend ${i}`
});

/** The answer to one request, or undefined for a 404. */
function answer(url: URL): unknown {
	const path = url.pathname;
	if (url.hostname === 'plc.directory') {
		const did = decodeURIComponent(path.slice(1));
		return {
			id: did,
			alsoKnownAs: [`at://${profile(did).handle}`],
			service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: PDS }]
		};
	}
	const params = url.searchParams;
	if (path.endsWith('app.bsky.actor.getProfile')) return profile(params.get('actor')!);
	if (path.endsWith('app.bsky.actor.getProfiles')) {
		return { profiles: params.getAll('actors').map((did, i) => profile(did, i + 1)) };
	}
	if (path.endsWith('app.bsky.feed.getAuthorFeed')) return { feed: [{ post: post(1) }] };
	if (path.endsWith('tools.atmo.api.getGithubProfile')) {
		return {
			login: 'octo',
			url: 'https://github.com/octo',
			totalContributions: 1,
			weeks: [{ days: [{ date: '2026-12-01', count: 1, level: 1 }] }]
		};
	}
	if (path.endsWith('com.atproto.repo.listRecords')) {
		const collection = params.get('collection');
		const record = (rkey: string, value: object) => ({
			uri: `at://${DID}/${collection}/${rkey}`,
			cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
			value: { $type: collection, ...value }
		});
		if (collection === 'community.lexicon.calendar.event') {
			return {
				records: EVENTS.map(([name, startsAt]) =>
					record(`3kev${name}`, { name, startsAt, mode: 'inperson', createdAt: startsAt })
				)
			};
		}
		if (collection === 'io.zzstoatzz.status.record') {
			return {
				records: [
					record('3kst2', {
						emoji: '🐸',
						expires: '2026-12-08T00:00:00.000Z',
						createdAt: '2026-12-07T00:00:00.000Z'
					}),
					record('3kst1', { emoji: '🌱', createdAt: '2026-12-01T00:00:00.000Z' })
				]
			};
		}
		if (collection === 'place.stream.livestream') {
			return {
				records: [
					record('3kls', {
						title: 'Live',
						url: 'https://stream.place/alice.example.com',
						createdAt: '2026-12-07T11:58:00.000Z'
					})
				]
			};
		}
		if (collection === 'fm.teal.alpha.feed.play') {
			return {
				records: [
					record('3kpl', {
						trackName: 'Song',
						artists: [{ artistName: 'Band' }],
						playedTime: '2026-12-07T11:00:00.000Z'
					})
				]
			};
		}
		if (collection !== 'site.standard.document') return { records: [] };
		return {
			records: [1, 2, 3].map((i) => ({
				uri: `at://${DID}/site.standard.document/3kdoc${i}`,
				cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
				value: {
					$type: 'site.standard.document',
					site: PUBLICATION,
					path: `/doc${i}`,
					title: `Doc ${i}`,
					publishedAt: `2026-11-0${i}T00:00:00.000Z`
				}
			}))
		};
	}
	if (path.endsWith('com.atproto.repo.getRecord')) {
		const uri = `at://${params.get('repo')}/${params.get('collection')}/${params.get('rkey')}`;
		if (uri === PUBLICATION) {
			return {
				uri,
				cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
				value: { $type: 'site.standard.publication', name: 'Blog', url: 'https://blog.example' }
			};
		}
	}
	if (path.endsWith('place.stream.live.getSegments')) {
		// A segment that started a minute before the first render's clock: "live" then, not later.
		return { segments: [{ record: { startTime: '2026-12-07T11:59:00.000Z' } }] };
	}
	if (path.endsWith('tools.atmo.api.getListenbrainzNowPlaying')) {
		return { listen: { track: 'Now', artist: 'Band', playedAt: '2026-12-07T12:00:00.000Z' } };
	}
	return undefined;
}

/** Every answer after a random delay, so loads finish in a different order each render. */
function network() {
	return vi.fn(async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		await new Promise((resolve) => setTimeout(resolve, Math.random() * 15));
		const body = answer(url);
		return body === undefined
			? new Response(
					JSON.stringify({ error: 'RecordNotFound', message: 'Could not locate record' }),
					{
						status: 400,
						headers: { 'content-type': 'application/json' }
					}
				)
			: new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
	});
}

async function renderOnce(at = '2026-12-07T12:00:00.000Z', visitor?: string) {
	clearDidDocuments();
	vi.setSystemTime(new Date(at));
	state.page.data = visitor ? { authDid: visitor } : {};
	vi.stubGlobal('fetch', network());
	const result = migrate({ did: DID, cards })!;
	const { view, data } = await loadView({
		did: DID,
		path: '/',
		base: '/p/alice.example.com',
		loaded: {
			site: result.site.value as never,
			pages: result.pages.map((page) => ({ uri: page.uri, value: page.value as never })),
			migrated: false,
			todo: result.todo,
			known: []
		}
	});
	const page = render(Site, { props: { view, data } });
	return { html: page.head + page.body, data: JSON.stringify({ ...data, atmo: view }) };
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('deterministic render', () => {
	it('renders a fixture twice to the same bytes', async () => {
		const first = await renderOnce();
		// The loads ran: their data is in the page.
		expect(first.data).toContain('"latestPost"');
		expect(first.data).toContain('"githubProfile"');
		expect(first.data).toContain('https://blog.example/doc1');
		expect(first.data).toContain('Friend 1');
		for (let i = 0; i < 3; i++) {
			const again = await renderOnce();
			expect(again.data).toBe(first.data);
			expect(again.html).toBe(first.html);
		}
	});

	it('renders the same bytes at different times and for different visitors', async () => {
		const first = await renderOnce('2026-12-07T12:00:00.000Z');
		// The time-dependent cards are on the page, with their data.
		expect(first.data).toContain('"upcomingEvents"');
		expect(first.data).toContain('"past"');
		expect(first.data).toContain('🐸');
		expect(first.data).toContain('"latestLivestream"');
		expect(first.html).toContain('<time');
		for (const [at, visitor] of [
			// Hours later: the status has expired, the stream is over, the play is older.
			['2026-12-08T09:00:00.000Z', DID],
			// Weeks later, the next event over, someone else signed in.
			['2027-01-01T00:00:00.000Z', FRIENDS[0]],
			['2026-11-01T00:00:00.000Z', undefined]
		] as const) {
			const again = await renderOnce(at, visitor);
			expect(again.data).toBe(first.data);
			expect(again.html).toBe(first.html);
		}
	});

	it('has no visitor and no clock in the page', async () => {
		const { html, data } = await renderOnce('2026-12-07T12:00:00.000Z', DID);
		for (const text of [html, data]) {
			expect(text).not.toContain('authDid');
			expect(text).not.toMatch(/"online"/);
			expect(text).not.toContain('2026-12-07T12:00:00');
			expect(text).not.toContain('listenbrainzNowPlaying:');
		}
		// Relative times ("3h ago") are filled in by the browser: the server writes only the
		// instant. Absolute dates ("Nov 3, 2026") stay.
		expect(html).toContain('<time datetime="2026-12-07T11:00:00.000Z"></time><!----> ago');
		expect(html).not.toMatch(/<time[^>]*>\d+[a-z]+\s*<\/time>/);
	});
});
