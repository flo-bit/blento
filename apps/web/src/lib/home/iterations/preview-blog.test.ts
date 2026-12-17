import { postLists, itemPageOf, type PageDocument } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { suggested } from '#lib/page-editor/design/catalog.ts';
import { readFeed, withFeed, type Feed } from '#lib/page/feed.ts';
import { copyLayout } from './edit-draft.ts';
import { blog, entriesOf, posts } from './preview-blog.ts';
import Preview from './Preview.svelte';
import { starterView } from './starter.ts';
import { homeDesigns } from './wobbly.ts';

vi.mock('$app/state', () => ({ page: { data: {}, url: new URL('https://atmo.page/') } }));

const link = (path: string) => `/?layout=blog&page=${path}`;
const draw = (design = homeDesigns[0], path = '/') =>
	render(Preview, {
		props: {
			layout: 'blog',
			choice: suggested(design),
			path,
			href: link,
			meta: { title: 'atmo.page', description: '' }
		}
	}).body;
const href = (slug: string) => `#${slug}`;
const list = () => blog().at(-1)!;
const copied = async () =>
	(await copyLayout('blog', suggested(homeDesigns[0]), 'https://atmo.page', async () => new Blob()))
		.doc;
const shown = (doc: PageDocument) => {
	const section = starterView(doc, '/', {
		media: (url) => url,
		link,
		postHref: href
	})?.view.sections.find((node) => node.type === 'leaf' && node.body.kind === 'list');
	return section?.type === 'leaf' && section.body.kind === 'list' && section.body.entries?.length
		? section.body.entries
		: undefined;
};
/** The copy with its list changed, as the editor hands it back. */
async function changed(change: (node: PageNode) => PageNode | undefined) {
	const doc = await copied();
	const { value } = doc.pages[0];
	const sections = (value.sections as PageNode[]).flatMap((node) =>
		node.id === list().id ? (change(node) ?? []) : node
	);
	return { ...doc, pages: [{ ...doc.pages[0], value: { ...value, sections } }] } as PageDocument;
}

describe('Blog', () => {
	it('is the real list of the owner’s posts, with no writing in it', () => {
		expect(readFeed(list())).toMatchObject({ sources: [{ kind: 'blog' }] });
		for (const { title, body } of posts) {
			expect(JSON.stringify(blog())).not.toContain(title);
			expect(JSON.stringify(blog())).not.toContain(body.slice(0, 30));
		}
	});

	it.each(homeDesigns)('lists each post once in $name, newest first', (design) => {
		const body = draw(design);
		const places = posts.map(({ title }) => body.indexOf(title));
		expect(places).toEqual([...places].sort((a, b) => a - b));
		expect(places[0]).toBeGreaterThan(0);
		expect(body.match(/<article/g)).toHaveLength(posts.length);
		expect([...posts].sort((a, b) => b.date.localeCompare(a.date))).toEqual(posts);
		expect(body).not.toMatch(/Nothing here yet|Sign in|github\.com|sign.?up/i);
		expect(body.match(/\/edit\/try/g)).toHaveLength(1);
	});

	it('opens a post on the starter’s own post page, and leads back to the list', () => {
		const [post] = posts;
		expect(draw()).toContain(`href="${link(`/posts/${post.slug}`).replaceAll('&', '&amp;')}"`);
		const body = draw(homeDesigns[0], `/posts/${post.slug}`);
		expect(body).toContain(post.title);
		expect(body).toContain('<article');
		expect(body).toContain(`href="${link('/').replaceAll('&', '&amp;')}"`);
	});

	it('says so for a post it does not have', () => {
		expect(draw(homeDesigns[0], '/posts/constructor')).toContain('Not found.');
	});
});

describe('an editable copy of Blog', () => {
	it('has the list and the page its posts open on, and no example writing', async () => {
		const doc = await copied();
		expect(doc.pages).toHaveLength(2);
		const [found] = postLists(doc.pages[0] as never);
		expect(itemPageOf(doc as never, found)?.value.path).toBe('/posts/:rkey');
		for (const { title } of posts) expect(JSON.stringify(doc)).not.toContain(title);
		expect(shown(doc)).toHaveLength(posts.length);
	});

	it('honors the number of posts', async () => {
		const feed: Feed = { sources: [{ kind: 'blog', count: 5 }], count: 2 };
		expect(shown(await changed((node) => withFeed(node, feed)))).toHaveLength(2);
	});

	const publication = 'at://did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/site.standard.publication/self';
	it.each<[string, Feed['sources']]>([
		['one publication', [{ kind: 'blog', count: 5, publication }]],
		['Bluesky posts', [{ kind: 'posts', count: 5 }]],
		[
			'a second source',
			[
				{ kind: 'blog', count: 5 },
				{ kind: 'events', count: 5 }
			]
		]
	])('shows no examples for %s', async (_, sources) => {
		expect(shown(await changed((node) => withFeed(node, { sources, count: 5 })))).toBeUndefined();
	});

	it('shows none for a removed or another list', async () => {
		expect(shown(await changed(() => undefined))).toBeUndefined();
		expect(entriesOf({ ...list(), id: 'other' }, href)).toBeUndefined();
	});
});
