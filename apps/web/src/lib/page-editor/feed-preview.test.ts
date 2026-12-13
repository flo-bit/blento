import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { depRecorder } from '@blento/sources';
import { readFeed, validateFeed, withFeed, type Feed } from '../page/feed.ts';
import type { FeedEvents } from '../page/types.ts';
import { PAGE_HOST } from '../page/context.ts';
import { upcomingFeed } from '../page/feed-events.ts';
import { leaves } from '../page/layout.ts';
import { openEditor } from './document.ts';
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

it.each(['bento', 'links', 'split'] as const)(
	'saves and renders live data in %s, in Preview and published HTML',
	async (layout) => {
		const repo = new FakeRepo(did);
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
		ed.start(layout === 'split' ? 'links' : layout);
		if (layout === 'split') {
			ed.setSeveral(true);
			const section = ed.addSection('links', 'split');
			ed.slot = { section, page: ed.open, split: 'media', original: ed.find(section)!.node };
		}
		const result = ed.addFeedRow(feed);
		if ('error' in result) throw new Error(result.error);
		const id = result.id;
		const section = ed.section!;
		const node = ed.find(id)!.node;
		expect(!!node.placement).toBe(layout === 'bento');
		ed.undo();
		expect(ed.find(id)).toBeFalsy();
		ed.redo();
		expect(readFeed(ed.find(id)!.node)).toEqual(feed);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const page = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		const site = repo.records.get('page.atmo.site/self')!.value;
		vi.stubGlobal(
			'fetch',
			vi.fn(async (input: RequestInfo | URL) => {
				const request = new URL(input instanceof Request ? input.url : String(input));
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
		expect(published?.body.kind).toBe('list');
		const preview = render(Preview, {
			props: {
				section,
				leaves: new Map([[id, leafOf(node, ed.doc, published, undefined)]]),
				phone: layout === 'links'
			},
			context: new Map([[PAGE_HOST, { did }]])
		}).body;
		const html = render(Site, { props: { view, data } }).body;
		for (const output of [preview, html]) {
			if (layout === 'split') {
				expect(output).toContain('data-split-side="media"');
				expect(output).not.toContain('Change card');
			}
			expect(output).toContain('From the reader');
			expect(output).toContain('Featured event');
			expect(output.indexOf('Featured event')).toBeLessThan(output.indexOf('From the reader'));
		}
	}
);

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
