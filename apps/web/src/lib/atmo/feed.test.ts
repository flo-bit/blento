import { describe, expect, it } from 'vitest';
import {
	authorFeed,
	itemsBinding,
	listNode,
	OWNER,
	query,
	repoRecords,
	TOOLS_ATMO,
	validateRecord,
	type PageNode
} from '@atmo-dev/kit/page';
import { depRecorder, type ResolveContext } from '@blento/sources';
import { readFeed, withFeed, type Feed, type FeedSource } from '#lib/page/feed.ts';
import { readNode, type AnyNode } from '#lib/page/bridge/item.ts';
import { listEntries } from './view.server.ts';

const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const other = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const publication = `at://${other}/site.standard.publication/news`;
const own = `at://${owner}/site.standard.publication/news`;
const itemPage = `at://${owner}/page.atmo.page/story`;
const rss = 'https://reader.example/feed';
const doc = 'site.standard.document';
const event = 'community.lexicon.calendar.event';
const blog: PageNode = {
	id: 'blog',
	kind: 'container',
	...listNode(
		repoRecords(doc),
		{ $type: 'page.atmo.binding#documents', publication: own, itemPage, view: 'compact' },
		5
	)
};
const mapped = (node: PageNode) =>
	readNode(node as unknown as AnyNode, {
		did: owner,
		todo: [],
		platformHex: () => undefined,
		detectPlatform: () => null
	});
const posts: FeedSource = { kind: 'posts', count: 1 };
const feed: Feed = {
	count: 10,
	sources: [
		{ kind: 'blog', publication: own, count: 3 },
		{ kind: 'blog', publication, count: 4 },
		{ kind: 'rss', url: rss, count: 4 },
		posts
	]
};

describe('live lists', () => {
	it('preserves ordinary fields on an immutable round trip and retains compatible item pages', () => {
		const node = {
			...blog,
			style: { width: 'narrow', extra: true },
			inputs: [...blog.inputs!, repoRecords(event, 5, 'other')]
		};
		const before = structuredClone(node);
		expect(readFeed(node)).toEqual({
			sources: [{ kind: 'blog', publication: own, count: 5 }],
			count: 5
		});
		const next = withFeed(node, feed);
		expect(node).toEqual(before);
		const record = JSON.parse(
			JSON.stringify({
				$type: 'page.atmo.page',
				site: `at://${owner}/page.atmo.site/self`,
				sections: [
					next,
					{
						id: 'links',
						kind: 'container',
						preset: 'links',
						layout: { $type: 'page.atmo.layout#flow' },
						children: [{ ...next, id: 'nested' }]
					}
				]
			})
		);
		expect(validateRecord(record)).toEqual([]);
		for (const list of [record.sections[0], record.sections[1].children[0]]) {
			expect(readFeed(list)).toEqual(feed);
			expect(mapped(list)?.leaf.body.kind).toBe('list');
		}
		expect(next.style).toMatchObject(node.style);
		expect(next.inputs![1]).toEqual(node.inputs[1]);
		expect(next.generatedChildren).toMatchObject({
			binding: { itemPage, view: 'compact' },
			maxItems: 3
		});
		const external = withFeed(next, { sources: [feed.sources[1]], count: 3 });
		expect(external.inputs![0].source).toMatchObject({ repo: other, collection: doc });
		expect(external.generatedChildren?.binding).not.toHaveProperty('itemPage');
	});
	it('distinguishes configured lists from legacy cards and unknown inputs', () => {
		const card = {
			id: 'rss',
			kind: 'container' as const,
			...listNode(
				query('tools.atmo.api.getRssFeed', { url: rss, limit: 4 }, TOOLS_ATMO),
				itemsBinding('items', 'card'),
				4
			)
		};
		const latest = {
			id: 'latest',
			kind: 'container' as const,
			...listNode(authorFeed(OWNER, 2), itemsBinding('feed', 'post'), 1)
		};
		expect(
			readFeed({ ...latest, ...listNode(authorFeed(OWNER, 5), itemsBinding('feed', 'post'), 5) })
				?.sources
		).toEqual([{ kind: 'posts', count: 5 }]);
		expect(
			readFeed({
				...blog,
				...listNode(
					repoRecords(event, 100),
					{ $type: 'page.atmo.binding#records', view: 'upcoming' },
					5
				)
			})?.sources
		).toEqual([{ kind: 'events', count: 5 }]);
		expect(mapped(card)?.kind).toBe('rssFeed');
		expect(mapped(latest)?.kind).toBe('latestPost');
		for (const node of [card, latest, { ...blog, inputs: [repoRecords('example.custom.list', 5)] }])
			expect(readFeed(node)).toBeUndefined();
		for (const primary of [posts, feed.sources[2]]) {
			const next = withFeed(blog, { sources: [primary], count: 1 });
			expect(mapped(next)?.leaf.body.kind).toBe('list');
		}
	});
	it('checks counts, canonical record URIs and distinct normalized source URLs', () => {
		const invalid: Feed[] = [
			...[0, 51, 2.1].map((count) => ({ ...feed, count })),
			...[0, 21, 2.1].map((count) => ({ count: 1, sources: [{ ...posts, count }] })),
			{ count: 1, sources: [] },
			{ count: 1, sources: [posts, posts] },
			{
				count: 1,
				sources: Array.from({ length: 9 }, (_, i) => ({ ...feed.sources[2], url: rss + i }))
			},
			{
				count: 1,
				sources: [
					feed.sources[2],
					{ ...feed.sources[2], url: 'https://READER.example:443/feed#top' }
				]
			}
		];
		for (const url of [
			'mailto:test@example.org',
			'javascript:alert(1)',
			'https://user:pass@example.org',
			'bad'
		])
			invalid.push({ count: 1, sources: [{ kind: 'rss', url, count: 1 }] });
		for (const uri of [
			publication + '#foo',
			publication + '/extra',
			publication.replace(other, 'alice.test'),
			publication.replace('publication', 'document')
		])
			invalid.push({ count: 1, sources: [{ kind: 'blog', publication: uri, count: 1 }] });
		for (const bad of invalid) {
			expect(() => withFeed(blog, bad)).toThrow();
			expect(readFeed({ ...blog, style: { feed: bad } } as PageNode)).toBeUndefined();
		}
	});
});

const date = (n: number) => `2026-12-${String(n).padStart(2, '0')}T00:00:00Z`;
const post = (n: number) => ({
	post: {
		uri: `at://${owner}/app.bsky.feed.post/k${n}`,
		cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
		author: { did: owner, handle: 'alice.example.com' },
		record: { $type: 'app.bsky.feed.post', text: `post ${n}`, createdAt: date(n) },
		indexedAt: date(30)
	}
});
function fixture() {
	const calls: URL[] = [];
	const deps = depRecorder();
	const sources: ResolveContext = {
		ownerDid: owner,
		keepPast: true,
		deps,
		known: {
			records: [
				{ uri: publication, value: { url: 'https://news.example/' } },
				{ uri: own, value: { url: 'https://me.example/' } }
			],
			collections: [
				{
					repo: other,
					collection: doc,
					records: [12, 10, 9].map((n) => ({
						uri: `at://${other}/${doc}/k${n}`,
						value: {
							$type: doc,
							site: n === 12 ? publication + '2' : publication,
							title: `story ${n}`,
							path: `/${n}`,
							publishedAt: date(n)
						}
					}))
				},
				{
					repo: owner,
					collection: doc,
					records: [
						{
							uri: `at://${owner}/${doc}/own`,
							value: { $type: doc, site: own, title: 'mine', path: '/mine', publishedAt: date(7) }
						}
					]
				},
				{
					repo: owner,
					collection: event,
					records: [1, 6, 8].map((n) => ({
						uri: `at://${owner}/${event}/k${n}`,
						value: { $type: event, name: `event ${n}`, startsAt: date(n) }
					}))
				}
			]
		},
		fetch: (async (input) => {
			const url = new URL(String(input));
			calls.push(url);
			if (url.origin === 'https://public.api.bsky.app')
				return Response.json({ feed: [post(5), post(11)] });
			if (url.origin === 'https://api.atmo.tools' && url.searchParams.get('url') === rss)
				return Response.json({
					feed: { url: rss },
					items: [
						{ title: 'undated', link: 'https://reader.example/0' },
						{ title: 'copy', link: 'https://news.example/10', date: date(10) },
						{ title: 'RSS', link: 'https://reader.example/4', date: '2026-12-05T01:00:00+02:00' }
					]
				});
			return Response.json({ error: 'NotFound' }, { status: 404 });
		}) as typeof fetch
	};
	return { calls, deps, ctx: { did: owner, base: '', pages: async () => [], sources } as const };
}

it('filters by publication, merges complete lists by instant, tolerates failures, deduplicates and caps results', async () => {
	const { calls, deps, ctx } = fixture();
	const sources: FeedSource[] = [
		...feed.sources.slice(0, 3),
		{ kind: 'events', count: 2 },
		{ kind: 'posts', count: 2 },
		{ kind: 'rss', url: 'https://missing.example/feed', count: 5 },
		{ kind: 'blog', count: 5 }
	];
	const entries = async (count: number) =>
		(await listEntries(withFeed(blog, { sources, count }) as unknown as AnyNode, ctx)).map((row) =>
			row.kind === 'post' ? (row.post.record as { text: string }).text : row.title
		);
	const expected = [
		'post 11',
		'story 10',
		'story 9',
		'event 8',
		'mine',
		'event 6',
		'post 5',
		'RSS',
		'undated'
	];
	expect(await entries(50)).toEqual(expected);
	expect(await entries(4)).toEqual(expected.slice(0, 4));
	const one = withFeed(blog, { count: 1, sources: [{ kind: 'rss', url: rss, count: 1 }] });
	expect(await listEntries(one as unknown as AnyNode, ctx)).toMatchObject([
		{ title: 'copy', date: date(10) }
	]);
	expect(calls.map((url) => url.pathname)).toEqual(
		expect.arrayContaining(['/xrpc/tools.atmo.api.getRssFeed', '/xrpc/app.bsky.feed.getAuthorFeed'])
	);
	expect(
		calls.every((url) =>
			['https://api.atmo.tools', 'https://public.api.bsky.app'].includes(url.origin)
		)
	).toBe(true);
	expect(deps.list().some(({ dep }) => dep.kind === 'records' && dep.did === other)).toBe(true);
});
