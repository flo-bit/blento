import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { depRecorder } from '@blento/sources';
import { validateRecord } from '@atmo-dev/kit/page';
import { preview as previewFeed } from './live.ts';
import { liveSource } from './live-canvas.svelte.ts';
import {
	bindingView,
	feedView,
	postCarousel,
	readFeed,
	validateFeed,
	withFeed,
	writingFeed,
	type Feed
} from '../page/feed.ts';
import type { FeedEvents } from '../page/types.ts';
import { PAGE_HOST } from '../page/context.ts';
import { upcomingFeed } from '../page/feed-events.ts';
import { leaves } from '../page/layout.ts';
import { openEditor } from './document.ts';
import { importTrial } from './guest.ts';
import { layoutDefault } from '../home/iterations/preview-choice.ts';
import { TemplateSession } from '../home/iterations/personal.svelte.ts';
import { layoutDocument } from '../home/iterations/edit-draft.ts';
import { personalize } from '../home/iterations/personal.ts';
import { starter, starterView } from '../home/iterations/starter.ts';
import { EditorState } from './editor.svelte.ts';
const { listEntries, loadView } = await import('../atmo/view.server.ts');
const { default: Site } = await import('../atmo/view/Site.svelte');
const { default: Preview } = await import('./canvas/Preview.svelte');
const { leafOf } = await import('./bridge.ts');

vi.mock('$app/state', () => ({
	page: { data: {}, url: new URL('https://atmo.page/p/example.org'), params: {} }
}));
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const other = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const collection = 'community.lexicon.calendar.event';
const uri = `at://${other}/${collection}/pin`;
const url = 'https://reader.example/rss';
const feed: Feed = {
	sources: [
		{ kind: 'events', count: 2, pins: [uri], soonest: true },
		{ kind: 'rss', count: 2, url }
	],
	count: 3
};

afterEach(() => {
	vi.unstubAllGlobals();
});

it('keeps only safe originals across personalized Feed preview, adoption and publication without changing existing feeds', async () => {
	const owner = 'did:plc:cccccccccccccccccccccccc';
	const rows = [
		'repost1',
		'repost2',
		'repost3',
		'selfRepost',
		'reply',
		'sensitive',
		'first',
		'second',
		'third',
		'fourth'
	].map((key) => {
		const did = key.startsWith('repost') ? other : owner;
		const uri = `at://${did}/app.bsky.feed.post/${key}`;
		const date = '2026-03-01T10:00:00Z';
		return {
			post: {
				uri,
				cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
				indexedAt: date,
				author: { did, handle: 'artist.example' },
				record: {
					$type: 'app.bsky.feed.post',
					text: key,
					createdAt: date,
					...(key === 'reply' && { reply: {} })
				},
				labels: key === 'sensitive' ? [{ src: owner, uri, val: 'porn', cts: date }] : []
			},
			...((key === 'selfRepost' || did !== owner) && {
				reason: {
					$type: 'app.bsky.feed.defs#reasonRepost',
					by: { did: owner, handle: 'artist.example' },
					indexedAt: date
				}
			})
		};
	});
	vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		if (url.pathname.endsWith('getAuthorFeed'))
			return Response.json({ feed: rows.slice(0, Number(url.searchParams.get('limit'))) });
		if (url.pathname.endsWith('getProfile'))
			return Response.json({ did: owner, handle: 'artist.example' });
		return Response.json({}, { status: 404 });
	});
	const account = new TemplateSession(owner);
	await account.prepare('feed');
	const data = { ...account.data, did: owner };
	const choice = layoutDefault('feed');
	const doc = layoutDocument('feed', choice, 'https://atmo.page');
	const existing = readFeed(doc.pages[0].value.sections!.at(-1)!)!;
	const entries = personalize(doc, 'feed', data);
	const picker = starterView(doc, { media: (s) => s, entries });
	expect(data.posts?.length).toBe(4);
	const repo = new FakeRepo(owner);
	const base = blankDocument(owner, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(repo.host(), base), async () => base);
	const copy = await starter('feed', choice, 'https://atmo.page', undefined, data);
	const draft = importTrial(copy.doc, base);
	ed.edit((current) => {
		current.site = draft.site;
		current.pages = draft.pages;
		current.tasks = draft.tasks;
	});
	const feed = readFeed(ed.find('preview-stream')!.node)!;
	const adopted = await previewFeed(feed, owner);
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	const page = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
	const site = repo.records.get('page.atmo.site/self')!.value;
	const published = await loadView({
		did: owner,
		path: '/',
		base: '',
		loaded: {
			site: site as never,
			pages: [{ uri: `at://${owner}/page.atmo.page/${ed.open}`, value: page as never }],
			migrated: false,
			todo: [],
			known: []
		}
	});
	const expected = ['first', 'second', 'third'].map((text) => ({
		kind: 'post',
		post: { record: { text } }
	}));
	for (const view of [picker.view, published.view])
		expect(leaves(view.sections).find((n) => n.id === 'preview-stream')?.body).toMatchObject({
			kind: 'list',
			entries: expected
		});
	expect(adopted.entries).toMatchObject(expected);
	expect((await previewFeed(existing, owner)).entries).toMatchObject(
		['repost1', 'repost2', 'repost3'].map((text) => ({ post: { record: { text } } }))
	);
});

it('uses writing layouts for blogs and non-channel feeds together, never for mixed content', () => {
	const blog = { kind: 'blog', count: 3 } as const;
	const channel = {
		kind: 'rss',
		url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCabcdefghijklmnopqrstuv',
		count: 3
	} as const;
	expect(writingFeed({ sources: [blog], count: 3 })).toBe(true);
	expect(writingFeed({ sources: [channel], count: 3 })).toBe(false);
	expect(writingFeed(feed)).toBe(false);
	expect(writingFeed({ sources: [blog, feed.sources[1]], count: 3 })).toBe(true);
	expect(writingFeed({ sources: [blog, channel], count: 3 })).toBe(false);
	expect(
		writingFeed({
			sources: [{ ...channel, url: 'https://youtube.com/feeds/videos.xml?playlist_id=a' }],
			count: 3
		})
	).toBe(false);
});

it('only fits post-only carousels, even when other sources return no items', () => {
	const posts = { kind: 'posts', count: 2 } as const;
	const carousel: Feed = { sources: [posts], count: 2, presentation: 'carousel' };
	expect(postCarousel({ ...carousel, presentation: 'grid' })).toBeUndefined();
	expect(postCarousel({ ...carousel, sources: [posts, ...feed.sources] })).toBeUndefined();
	expect(
		postCarousel({ ...carousel, sources: [posts, { ...posts, authorDid: other }] }, did)
	).toEqual({});
});

it.each([
	['bento', false],
	['links', false],
	['links', 'writing'],
	['links', true],
	['split', false],
	['section', false],
	['bento', true],
	['section', true],
	['section', 'gallery'],
	['section', 'writing'],
	['gallery', 'stack'],
	['gallery', 'gallery'],
	['carousel', 'stack'],
	['carousel', 'unset']
] as const)(
	'saves and renders live data in %s, in Preview and published HTML (posts: %s)',
	async (layout, posts) => {
		const repo = new FakeRepo(did);
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
		ed.start(layout === 'bento' ? layout : 'links');
		if (layout === 'carousel' || layout === 'gallery') ed.addSection('links', layout);
		if (layout === 'split') {
			ed.setSeveral(true);
			const section = ed.addSection('links', 'split');
			ed.slot = { section, page: ed.open, split: 'media', original: ed.find(section)!.node };
		}
		const configured: Feed =
			posts === 'writing' || layout === 'carousel' || posts === 'stack'
				? {
						sources: [feed.sources[1]],
						count: 2,
						...(posts !== 'unset' && { presentation: posts === 'stack' ? 'stack' : 'featured' })
					}
				: posts
					? {
							sources: [{ kind: 'posts', authorDid: other, count: 2, mediaOnly: true }],
							count: 2,
							presentation: posts === 'gallery' ? 'gallery' : 'carousel'
						}
					: { ...feed, presentation: layout === 'section' ? 'grid' : 'carousel' };
		const mixed = layout === 'links' && posts === 'writing';
		if (mixed) {
			expect(
				ed.addFromUrls(['https://open.spotify.com/track/abc', 'https://youtu.be/abcd1234XYZ'])
			).toHaveProperty('id');
		}
		if (layout === 'section') ed.setSeveral(true);
		const result =
			layout === 'section' && ed.addList(configured)
				? { id: ed.currentId! }
				: ed.addFeedRow(configured);
		if ('error' in result) throw new Error(result.error);
		const id = result.id;
		const section = ed.section!;
		const node = ed.find(id)!.node;
		expect(!!node.placement).toBe(layout === 'bento');
		ed.undo();
		expect(ed.find(id)).toBeFalsy();
		ed.redo();
		expect(readFeed(ed.find(id)!.node)).toEqual(configured);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const page = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(page)).toEqual([]);
		const site = repo.records.get('page.atmo.site/self')!.value;
		vi.stubGlobal(
			'fetch',
			vi.fn(async (input: RequestInfo | URL) => {
				const request = new URL(input instanceof Request ? input.url : String(input));
				if (request.pathname.endsWith('getAuthorFeed'))
					return Response.json({
						feed: ['public', 'hidden'].map((key) => ({
							post: {
								uri: `at://${other}/app.bsky.feed.post/${key}`,
								cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
								indexedAt: '2026-04-01T10:00:00Z',
								author: { did: other, handle: 'river.example', displayName: 'River Lane' },
								record: {
									$type: 'app.bsky.feed.post',
									text: `Studio ${key}`,
									createdAt: '2026-04-01T10:00:00Z'
								},
								labels:
									key === 'hidden'
										? [
												{
													src: did,
													uri: `at://${other}/app.bsky.feed.post/${key}`,
													val: 'porn',
													cts: '2026-04-01T10:00:00Z'
												}
											]
										: [],
								embed: {
									$type: 'app.bsky.embed.images#view',
									images: [
										{
											thumb: `https://cdn.bsky.app/${key}.jpg`,
											fullsize: `https://cdn.bsky.app/full/${key}.jpg`,
											alt: key
										}
									]
								}
							}
						}))
					});
				if (request.pathname.endsWith('getRssFeed'))
					return Response.json({
						feed: { url },
						items: [{ title: 'From the reader', link: 'https://reader.example/1' }]
					});
				if (request.pathname.endsWith('getProfile'))
					return Response.json({ did, handle: 'alice.example.com' });
				return Response.json({ error: 'NotFound' }, { status: 404 });
			})
		);
		const { view, data } = await loadView({
			did,
			path: '/',
			base: '/p/example.org',
			loaded: {
				site: site as never,
				pages: [{ uri: `at://${did}/page.atmo.page/${ed.open}`, value: page as never }],
				migrated: false,
				todo: [],
				known: [
					{
						uri,
						value: { $type: collection, name: 'Featured event', startsAt: '2026-01-03T00:00:00Z' }
					}
				]
			}
		});
		const published = leaves(view.sections).find((leaf) => leaf.id === id);
		expect(published?.body).toMatchObject({
			kind: 'list',
			...(configured.presentation && { view: configured.presentation })
		});
		const preview = render(Preview, {
			props: {
				section,
				stored: layout === 'section' ? published : undefined,
				leaves: new Map(
					(mixed ? section.children! : [node]).map((child) => [
						child.id,
						leafOf(
							child,
							ed.doc,
							leaves(view.sections).find((leaf) => leaf.id === child.id),
							undefined
						)
					])
				),
				phone: layout === 'links'
			},
			context: new Map([[PAGE_HOST, { did }]])
		}).body;
		const html = render(Site, { props: { view, data } }).body;
		for (const output of [preview, html]) {
			if (mixed) {
				expect(output.match(/data-solo/g)).toHaveLength(2);
				expect(output).toMatch(/--card-phone-shape: 0\.9.*--card-shape: 1\.7778.*From the reader/s);
				expect(output).not.toContain('<iframe');
			}
			if (layout === 'carousel' || posts === 'stack') {
				expect(output).toContain(
					layout === 'gallery' ? 'data-layout="Grid"' : 'data-layout="carousel"'
				);
				expect(output).toContain('data-feed-layout="featured"');
				expect(output).toContain('From the reader');
				expect(output).not.toContain('class="writing ');
				continue;
			}
			if (posts === 'writing') {
				expect(output).toContain('data-feed-layout="featured"');
				expect(output).toContain('From the reader');
				expect(output).toContain('class="writing ');
				continue;
			}
			if (posts === 'gallery') {
				expect(output).toContain('data-layout="Grid"');
				expect(output).toContain('data-photo');
				expect(output).toContain('full/public.jpg');
				expect(output).toContain('alt="public"');
				expect(output).not.toContain('hidden.jpg');
				expect(output).not.toContain('data-post-carousel');
				expect(output).not.toContain('Studio public');
				continue;
			}
			if (posts) {
				expect(output).toContain('data-post-carousel');
				expect(output).toContain('River Lane');
				expect(output).toContain('public.jpg');
				expect(output).not.toContain('hidden.jpg');
				expect(output).toContain('Studio hidden');
				continue;
			}
			if (layout === 'split') {
				expect(output).toContain('data-split-side="media"');
				expect(output).not.toContain('Change card');
			}
			expect(output).toContain(layout === 'section' ? 'grid-cols-' : 'snap-mandatory');
			expect(output).toContain('From the reader');
			expect(output).toContain('Featured event');
			expect(output.indexOf('Featured event')).toBeLessThan(output.indexOf('From the reader'));
		}
	}
);

it.each(['compact', 'card'] as const)(
	'retains the %s binding and request when only the layout changes',
	async (view) => {
		const source: Feed = { sources: [{ kind: 'rss', url, count: 3 }], count: 3 };
		const node = withFeed({ id: 'live', kind: 'container' }, source);
		Object.assign(node.generatedChildren!.binding, { view });
		const grid = withFeed(node, { ...source, presentation: 'grid' });
		const stack = withFeed(grid, { ...source, presentation: 'stack' });
		expect(liveSource(grid)).toEqual(liveSource(stack));
		expect(feedView(readFeed(stack)?.presentation, bindingView(stack))).toBe(view);
		const fetcher = vi.fn(async () =>
			Response.json({
				feed: { url },
				items: [{ title: 'News', summary: 'Long story', link: 'https://reader.example/story' }]
			})
		);
		vi.stubGlobal('fetch', fetcher);
		for (const next of [grid, stack]) {
			const rows = await listEntries(next as never, {
				did,
				base: '',
				pages: async () => [],
				sources: { ownerDid: did, fetch: fetcher }
			});
			const browser = await previewFeed(
				readFeed(next)!,
				undefined,
				undefined,
				bindingView(next) === 'compact'
			);
			expect(browser.entries).toEqual(rows);
			expect(rows).toMatchObject([
				{ title: 'News', description: view === 'compact' ? undefined : 'Long story' }
			]);
		}
	}
);

it('never resolves a guest identity and sends only the selected account and filter', async () => {
	const requests: URL[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL) => {
			requests.push(new URL(input instanceof Request ? input.url : String(input)));
			return Response.json({ feed: [] });
		})
	);
	const implicit: Feed = {
		sources: [
			{ kind: 'events', count: 3 },
			{ kind: 'posts', count: 3 },
			{ kind: 'blog', count: 2 }
		],
		count: 8
	};
	expect((await previewFeed(implicit, undefined)).state).toBe('owner');
	expect(requests).toHaveLength(0);
	await previewFeed(
		{
			...implicit,
			sources: [...implicit.sources, { kind: 'posts', count: 2, authorDid: other, mediaOnly: true }]
		},
		undefined
	);
	expect(requests).toHaveLength(1);
	expect(requests[0].origin).toBe('https://public.api.bsky.app');
	expect(requests[0].searchParams.get('filter')).toBe('posts_with_media');
	expect(requests[0].searchParams.get('actor')).toBe(other);
});

it('converts an event link and preserves extension data when switching appearance', () => {
	const original = withFeed({ id: 'live', kind: 'container' }, feed);
	const style = original.style as unknown as { feed: Feed & { future: string } };
	style.feed.future = 'retain';
	const event = style.feed.sources[0];
	Object.assign(event, {
		futureSource: 'keep',
		pins: [`https://atmo.rsvp/p/${other}/e/pin?ref=web`]
	});
	const next = withFeed(original, { ...readFeed(original)!, presentation: 'grid' });
	expect(next.style).toMatchObject({
		feed: {
			future: 'retain',
			presentation: 'grid',
			sources: [{ futureSource: 'keep', pins: [uri] }, feed.sources[1]]
		}
	});
});

it('binds multiple Bluesky authors only through the supported author feed', async () => {
	const posts = { kind: 'posts' as const, count: 3 };
	const value = { sources: [posts, { ...posts, authorDid: other }], count: 6 };
	const node = withFeed({ id: 'live', kind: 'container' }, value);
	expect(readFeed(node)).toEqual(value);
	for (const authorDid of ['alice.example.com', 'https://example.com', '']) {
		expect(() => validateFeed({ sources: [{ ...posts, authorDid }], count: 3 })).toThrow();
	}
	const deps = depRecorder();
	const actors: string[] = [];
	await listEntries(node as never, {
		did,
		base: '',
		pages: async () => [],
		sources: {
			ownerDid: did,
			deps,
			fetch: (async (input) => {
				const request = new URL(String(input));
				expect(request.origin).toBe('https://public.api.bsky.app');
				expect(request.searchParams.get('filter')).toBe('posts_no_replies');
				actors.push(request.searchParams.get('actor')!);
				return Response.json({ feed: [] });
			}) as typeof fetch
		}
	});
	expect(actors.sort()).toEqual([did, other]);
	expect(deps.list().map((d) => d.dep)).toContainEqual({
		kind: 'records',
		did: other,
		collection: 'app.bsky.feed.post'
	});
});

it('bounds record reads, keeps pins and filters before cutting a stored upcoming list', async () => {
	const source = { kind: 'events' as const, count: 2, soonest: true, pins: [uri] };
	for (const pins of [
		[uri, uri],
		[uri.replace(collection, 'app.bsky.feed.post')],
		[uri.replace(other, 'example.org')],
		Array.from({ length: 8 }, (_, i) => uri + i)
	]) {
		expect(() => validateFeed({ sources: [{ ...source, pins }], count: 2 })).toThrow();
	}
	const node = withFeed({ id: 'live', kind: 'container' }, { sources: [source], count: 2 });
	const deps = depRecorder();
	const record = (uri: string, day: number) => ({
		uri,
		value: { $type: collection, name: `Event ${day}`, startsAt: `2026-01-0${day}T00:00:00Z` }
	});
	let events: FeedEvents | undefined;
	const entries = await listEntries(
		node as never,
		{
			did,
			base: '',
			pages: async () => [],
			sources: {
				ownerDid: did,
				deps,
				keepPast: true,
				known: {
					records: [record(uri, 1)],
					collections: [
						{
							repo: did,
							collection,
							records: [2, 3, 4].map((day) => record(`at://${did}/${collection}/k${day}`, day))
						}
					]
				}
			}
		},
		(e) => {
			events = e;
		}
	);
	expect(entries).toMatchObject([{ title: 'Event 1' }]);
	expect(events?.candidates).toHaveLength(3);
	expect(upcomingFeed(entries, events!, Date.parse('2026-01-02T18:00:00Z'))).toMatchObject([
		{ title: 'Event 1' },
		{ title: 'Event 3' }
	]);
	expect(upcomingFeed(entries, events!, Date.parse('2026-01-03T18:00:00Z'))).toMatchObject([
		{ title: 'Event 1' },
		{ title: 'Event 4' }
	]);
	expect(deps.list().map((d) => d.dep)).toContainEqual({
		kind: 'records',
		did: other,
		collection,
		rkey: 'pin'
	});
});
