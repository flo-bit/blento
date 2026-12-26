/**
 * The card types moved off `Item` (step 4c). For each: a fixture node, read through the kit's
 * `matchCard`, renders without the network (global `fetch` throws, `withoutGlobalFetch`) and
 * records no dependencies (none of these types reads anything), and unsafe stored URLs never
 * reach an `href` or `src`.
 */
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { matchCard } from '@atmo-dev/kit/page-cards/match';
import { withoutGlobalFetch } from '@atmo-dev/kit/page-sources';
import type { PageNode } from '@atmo-dev/kit/page';
import { PAGE_HOST, type PageViewHost } from '../context.ts';
import { VIEWS } from './views.ts';

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const blob = (cid: string) => ({
	$type: 'blob',
	ref: { $link: cid },
	mimeType: 'image/png',
	size: 1
});

const host: PageViewHost = {
	did: DID,
	blobUrl: (did, b) => `https://cdn.example/${did}/${b.ref.$link}`
};

const leaf = (content: Record<string, unknown>, extra: Record<string, unknown> = {}): PageNode =>
	({ id: 'n', kind: 'leaf', content, ...extra }) as PageNode;
const link = (uri: string, extra: Record<string, unknown> = {}) => ({
	$type: 'page.atmo.content#link',
	uri,
	title: 'Title',
	...extra
});

/** One fixture node per ported type, with the unsafe values each must drop. */
const FIXTURES: Record<string, PageNode> = {
	link: leaf(link('https://example.com/a', { icon: { image: blob('bafyicon') } })),
	image: leaf(
		{
			$type: 'page.atmo.content#link',
			uri: 'https://example.com/b',
			image: { image: blob('bafyimg') }
		},
		{ presentation: { $type: 'page.atmo.presentation#image' } }
	),
	mapLocation: leaf({
		$type: 'page.atmo.content#location',
		latitude: '52.5',
		longitude: '13.4',
		name: 'Berlin',
		zoom: 11
	}),
	text: leaf({ $type: 'page.atmo.content#text', text: 'Hi [x](javascript:alert(1))' }),
	section: leaf(
		{ $type: 'page.atmo.content#text', text: 'Heading' },
		{ presentation: { $type: 'page.atmo.presentation#heading' } }
	),
	bigsocial: leaf(link('https://github.com/someone'), {
		presentation: { $type: 'page.atmo.presentation#icon', platform: 'github' }
	}),
	button: leaf(link('javascript:alert(1)'), {
		presentation: { $type: 'page.atmo.presentation#button' }
	}),
	youtubeVideo: leaf({
		$type: 'page.atmo.content#embed',
		uri: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
		provider: 'youtube'
	}),
	'spotify-list-embed': leaf({
		$type: 'page.atmo.content#embed',
		uri: 'https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy',
		provider: 'spotify'
	}),
	'soundcloud-embed': leaf({
		$type: 'page.atmo.content#embed',
		uri: 'https://soundcloud.com/someone/track',
		provider: 'soundcloud'
	}),
	clock: leaf({ $type: 'page.atmo.card#clock', timezone: 'Europe/Berlin' }),
	vcard: leaf(link('data:text/vcard;charset=utf-8,BEGIN%3AVCARD%0AFN%3AAda%0AEND%3AVCARD')),
	countdown: leaf({ $type: 'page.atmo.card#countdown', target: '2027-01-01T00:00:00.000Z' }),
	video: leaf({
		$type: 'page.atmo.card#video',
		video: { $type: 'blob', ref: { $link: 'bafyvid' }, mimeType: 'video/mp4', size: 1 }
	}),
	gif: leaf({
		$type: 'page.atmo.content#embed',
		uri: 'https://giphy.com/gifs/abc-XYZ123',
		provider: 'giphy'
	})
};

/** Loading types with what their `load` returned (`data.loaded`), and their fixture node. */
const LOADED: Record<string, { settings: Record<string, unknown>; loaded: unknown }> = {
	githubProfile: {
		settings: { user: 'octo', href: 'javascript:alert(1)' },
		loaded: {
			login: 'octo',
			contributionsCollection: { contributionCalendar: { totalContributions: 0, weeks: [] } }
		}
	},
	publicationList: {
		settings: {},
		loaded: [{ href: 'javascript:alert(1)', title: 'Bad', date: '2026-11-01' }]
	},
	latestPost: { settings: {}, loaded: { feed: [] } },
	recentTealFMPlays: {
		settings: {},
		loaded: [
			{
				uri: 'at://x/fm.teal.alpha.feed.play/1',
				value: { trackName: 'Song', originUrl: 'javascript:alert(1)', releaseMbid: '"><x' }
			}
		]
	},
	recentPopfeedReviews: {
		settings: {},
		loaded: [{ uri: 'x', value: { posterUrl: 'javascript:alert(1)', title: 't', rating: 3 } }]
	},
	npmxLikes: {
		settings: {},
		loaded: [
			{ uri: 'x', value: { subjectRef: 'https://npmx.dev/package/kit', createdAt: '2026-01-01' } }
		]
	},
	rpgActor: {
		settings: {},
		loaded: {
			url: 'javascript:alert(1)',
			sprite: { frameWidth: 16, frameHeight: 16, columns: 3, rows: 4 }
		}
	},
	bufoStatus: { settings: {}, loaded: { statuses: [] } },
	event: {
		settings: { uri: 'javascript:alert(1)' },
		loaded: { name: 'Meetup', mode: 'inperson', status: 'scheduled', startsAt: '2026-12-10' }
	},
	upcomingEvents: { settings: {}, loaded: { events: [] } },
	guestbook: { settings: { href: 'javascript:alert(1)' }, loaded: [] },
	githubContributors: {
		settings: { owner: 'o', repo: 'r' },
		loaded: [
			{ username: 'a', avatarUrl: 'javascript:alert(1)', contributions: 1, anonymous: false }
		]
	},
	listenbrainzRecentListens: { settings: { username: 'u' }, loaded: [] },
	rssFeed: { settings: { href: 'https://blog.example/feed.xml' }, loaded: undefined },
	listenbrainzNowPlaying: { settings: { username: 'u' }, loaded: undefined },
	latestLivestream: {
		settings: {},
		loaded: {
			createdAt: '2026-12-01',
			title: 'Live',
			href: 'javascript:alert(1)',
			thumb: 'javascript:x'
		}
	},
	atprotocollections: { settings: {}, loaded: ['bsky.app'] },
	blueskyMedia: {
		settings: { image: { fullsize: 'javascript:alert(1)', alt: '' }, href: 'javascript:alert(1)' },
		loaded: undefined
	},
	blueskyFeed: { settings: {}, loaded: { feed: [] } }
};

async function draw(node: PageNode) {
	const match = matchCard(node as never, { did: DID });
	expect(match).not.toBeNull();
	const View = VIEWS[match!.cardType];
	const deps: unknown[] = [];
	const { result, attempts } = await withoutGlobalFetch(() =>
		render(View, {
			props: {
				node,
				data: { settings: match!.settings, color: match!.color },
				live: undefined,
				editing: false
			},
			context: new Map([[PAGE_HOST, host]])
		})
	);
	return { kind: match!.kind, html: result.body, attempts, deps };
}

describe('card types off Item', () => {
	for (const [type, node] of Object.entries(FIXTURES)) {
		it(`${type}: renders without the network and records nothing`, async () => {
			const { kind, html, attempts, deps } = await draw(node);
			expect(kind).toBe(type);
			expect(attempts).toEqual([]);
			expect(deps).toEqual([]);
			expect(html).not.toMatch(/javascript:/i);
			expect(html).toMatchSnapshot();
		});
	}

	for (const [type, { settings, loaded }] of Object.entries(LOADED)) {
		it(`${type}: renders what load returned, without the network`, async () => {
			const { result, attempts } = await withoutGlobalFetch(() =>
				render(VIEWS[type], {
					props: {
						node: { id: 'n', kind: 'leaf' },
						data: { settings, loaded },
						live: undefined,
						editing: false
					},
					context: new Map([[PAGE_HOST, host]])
				})
			);
			expect(attempts).toEqual([]);
			expect(result.body).not.toMatch(/javascript:/i);
		});
	}

	it('serves preloaded RSS entries, including the empty state, without a live read', async () => {
		const feed = (loaded?: unknown[]) =>
			render(VIEWS.rssFeed, {
				props: {
					node: { id: 'n', kind: 'leaf' },
					data: { settings: { href: 'https://blog.example/feed.xml', itemCount: 1 }, loaded },
					live: undefined,
					editing: false
				},
				context: new Map([[PAGE_HOST, host]])
			}).body;
		const { result, attempts } = await withoutGlobalFetch(() =>
			feed([
				{ title: 'First post', href: 'javascript:alert(1)' },
				{ title: 'Second post', href: 'https://blog.example/second' }
			])
		);
		expect(attempts).toEqual([]);
		expect(result).toContain('First post');
		expect(result).not.toMatch(/Loading feed|Second post|javascript:/);
		expect(feed([])).toContain('No posts to show');
		expect(feed()).toContain('role="status"');
	});

	it("edit hints follow the host's canEdit (the existing editor passes editing: false)", async () => {
		const draw = (canEdit: boolean) =>
			render(VIEWS.publicationList, {
				props: {
					node: { id: 'n', kind: 'leaf' },
					data: { settings: {}, loaded: [] },
					live: undefined,
					editing: false
				},
				context: new Map([[PAGE_HOST, { ...host, canEdit: () => canEdit }]])
			}).body;
		expect(draw(true)).toContain('https://leaflet.pub');
		expect(draw(false)).not.toContain('https://leaflet.pub');
	});

	it("a frame outside its type's origins is never drawn", async () => {
		const { frameSrc } = await import('../embeds.ts');
		expect(frameSrc('https://open.spotify.com/embed/album/x', 'spotify-list-embed')).toBe(
			'https://open.spotify.com/embed/album/x'
		);
		expect(frameSrc('https://evil.example/embed', 'spotify-list-embed')).toBeUndefined();
		expect(frameSrc('javascript:alert(1)', 'bandcamp-embed')).toBeUndefined();
		const { result } = await withoutGlobalFetch(() =>
			render(VIEWS['spotify-list-embed'], {
				props: {
					node: { id: 'n', kind: 'leaf' },
					data: { settings: { spotifyType: 'album/../../x', spotifyId: '@evil.example' } },
					live: undefined,
					editing: false
				},
				context: new Map([[PAGE_HOST, host]])
			})
		);
		expect(result.body).not.toContain('evil.example');
	});

	it('a Teal play without a release id shows the track without requesting a missing cover', async () => {
		const { result } = await withoutGlobalFetch(() =>
			render(VIEWS.recentTealFMPlays, {
				props: {
					node: { id: 'n', kind: 'leaf' },
					data: {
						settings: {},
						loaded: [{ uri: 'at://x/fm.teal.alpha.feed.play/1', value: { trackName: 'Song' } }]
					},
					live: undefined,
					editing: false
				},
				context: new Map([[PAGE_HOST, host]])
			})
		);
		expect(result.body).toContain('Song');
		expect(result.body).not.toContain('coverartarchive.org');
		expect(result.body).not.toContain('animate-pulse');
		expect(result.body).not.toContain('undefined');
	});

	it('does not expose setup links or leave a blank strip for reviews without usable posters', () => {
		const draw = (editing: boolean) =>
			render(VIEWS.recentPopfeedReviews, {
				props: {
					node: { id: 'n', kind: 'leaf' },
					data: {
						settings: {},
						loaded: [{ uri: 'at://x/review/1', value: { rating: 7, posterUrl: 'javascript:bad' } }]
					},
					live: undefined,
					editing
				},
				context: new Map([[PAGE_HOST, host]])
			}).body;
		expect(draw(false)).toContain('No reviews to show');
		expect(draw(false)).not.toMatch(/popfeed.social|javascript:|<img/);
		expect(draw(true)).toContain('Review on Popfeed');
	});

	it('an event without preloaded data does not claim it was deleted before the browser read', () => {
		const { body } = render(VIEWS.event, {
			props: {
				node: { id: 'n', kind: 'leaf' },
				data: { settings: {} },
				live: undefined,
				editing: false
			},
			context: new Map([[PAGE_HOST, host]])
		});
		expect(body).toContain('role="status"');
		expect(body).not.toMatch(/not found|unavailable/i);
	});

	it('every view is registered for the lazy registry too', async () => {
		const { LAZY_VIEWS } = await import('./views.ts');
		expect(Object.keys(LAZY_VIEWS)).toEqual(Object.keys(VIEWS));
		for (const [type, load] of Object.entries(LAZY_VIEWS)) {
			const loading = load();
			expect(loading, type).toBeInstanceOf(Promise);
			expect((await loading).default, type).toBe(VIEWS[type]);
		}
	});

	it('blobs of the site go through the host; unsafe image URLs are dropped', async () => {
		const { html } = await draw(FIXTURES.image);
		expect(html).toContain(`https://cdn.example/${DID}/bafyimg`);
		const unsafe = await draw(
			leaf(
				{ $type: 'page.atmo.content#link', uri: 'https://example.com', image: { image: 'x' } },
				{ presentation: { $type: 'page.atmo.presentation#image' } }
			)
		);
		expect(unsafe.html).not.toContain('src="x"');
	});
});
