import { describe, expect, it } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { layoutsFor, readFeed, withFeed, type Feed } from '../page/feed.ts';
import { withAdded, withCount, withoutSource, withSource, withTotal } from './feed-edit.ts';
import { sourceLabel, sourcesDescription, sourcesLabel } from './source-labels.ts';
import { summarize } from '../page/feed-entry.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const other = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const pub = `at://${other}/site.standard.publication/press`;
const posts: Feed = { sources: [{ kind: 'posts', count: 5 }], count: 5 };

describe('inline feed edits', () => {
	it('keeps a single total in step with its source', () => {
		expect(withCount(posts, 0, 7)).toEqual({
			...posts,
			sources: [{ kind: 'posts', count: 7 }],
			count: 7
		});
		expect(() => withCount(posts, 3, 2)).toThrow();
	});
	it('keeps a mixed cap unless it was automatic', () => {
		const mixed = withAdded(posts, { kind: 'rss', url: 'https://example.org/rss', count: 3 });
		expect(mixed.count).toBe(8);
		expect(withCount(mixed, 1, 5).count).toBe(10);
		const capped = withTotal(mixed, 6);
		expect(capped.count).toBe(6);
		expect(withCount(capped, 1, 5).count).toBe(6);
		expect(withoutSource(capped, 1)).toMatchObject({ sources: [{ kind: 'posts' }], count: 5 });
		expect(() => withoutSource(posts, 0)).toThrow();
	});
	it('rejects partial or duplicate sources and leaves the feed alone', () => {
		expect(() => withSource(posts, 0, { authorDid: '' })).toThrow();
		const blog = withAdded(posts, { kind: 'blog', publication: pub, count: 2 });
		expect(() => withAdded(blog, { kind: 'blog', publication: pub, count: 2 })).toThrow(/once/);
		expect(() => withAdded(posts, { kind: 'rss', url: 'not a feed', count: 2 })).toThrow();
	});
	it('never strands Gallery or Titles on sources that cannot fill them', () => {
		const gallery: Feed = {
			sources: [{ kind: 'posts', count: 6, mediaOnly: true }],
			count: 6,
			presentation: 'gallery'
		};
		expect(withSource(gallery, 0, { mediaOnly: undefined }).presentation).toBe('grid');
		// An added Bluesky account joins the photos rather than breaking the gallery.
		expect(withAdded(gallery, { kind: 'posts', authorDid: other, count: 3 })).toMatchObject({
			presentation: 'gallery',
			sources: [{}, { mediaOnly: true }]
		});
		const titles: Feed = {
			...withAdded(posts, { kind: 'rss', url: 'https://e.org/rss', count: 3 })
		};
		const rss = withoutSource({ ...titles, presentation: 'grid' }, 0);
		expect(
			withAdded({ ...rss, presentation: 'headlines' }, { kind: 'posts', count: 2 }).presentation
		).toBe('stack');
		expect(layoutsFor(posts.sources)).not.toContain('headlines');
		expect(layoutsFor(posts.sources)).not.toContain('gallery');
		expect(layoutsFor(rss.sources)).toEqual(
			expect.arrayContaining(['stack', 'list', 'headlines', 'grid', 'featured', 'carousel'])
		);
	});
	it('keeps pinned events and their order setting', () => {
		const pin = `at://${did}/community.lexicon.calendar.event/one`;
		const events: Feed = {
			sources: [{ kind: 'events', count: 2, soonest: true, pins: [pin] }],
			count: 2
		};
		expect(withCount(events, 0, 3).sources[0]).toEqual({
			kind: 'events',
			count: 3,
			soonest: true,
			pins: [pin]
		});
		const two = withSource(events, 0, {
			pins: [pin, `at://${did}/community.lexicon.calendar.event/two`]
		});
		expect(() => withCount(two, 0, 1)).toThrow(/pinned/);
	});
});

describe('source labels', () => {
	it('names sources without DIDs or AT URIs', () => {
		const known = { ownerHandle: 'ada.example', handles: { [other]: 'river.example' } };
		expect(sourceLabel({ kind: 'posts', count: 5 }, known)).toBe('@ada.example');
		expect(sourceLabel({ kind: 'posts', count: 5 })).toBe('My posts');
		expect(sourceLabel({ kind: 'posts', authorDid: other, count: 5 }, known)).toBe(
			'@river.example'
		);
		expect(sourceLabel({ kind: 'posts', authorDid: other, count: 5 })).toBe('Bluesky');
		expect(sourceLabel({ kind: 'blog', publication: pub, count: 5 })).toBe('Articles');
		expect(
			sourceLabel(
				{ kind: 'blog', publication: pub, count: 5 },
				{ publications: { [pub]: 'Press' } }
			)
		).toBe('Press');
		expect(sourceLabel({ kind: 'rss', url: 'https://www.journal.example/feed', count: 5 })).toBe(
			'journal.example'
		);
		const mixed = [
			{ kind: 'posts' as const, authorDid: other, count: 5 },
			{ kind: 'rss' as const, url: 'https://journal.example/rss', count: 5 }
		];
		expect(sourcesLabel(mixed)).toBe('2 sources');
		expect(sourcesDescription(mixed, known)).toBe(
			'Sources: Bluesky @river.example, RSS journal.example'
		);
		expect(sourcesDescription(mixed)).not.toMatch(/did:/);
	});
});

describe('entry summaries', () => {
	it('reads posts and links safely', () => {
		expect(
			summarize({
				kind: 'link',
				href: 'javascript:alert(1)',
				title: 'Bad',
				image: 'javascript:x'
			})
		).toMatchObject({ href: undefined, image: undefined });
		const post = summarize({
			kind: 'post',
			post: {
				uri: `at://${other}/app.bsky.feed.post/abc`,
				cid: 'x',
				author: { did: other, handle: 'river.example', displayName: 'River' },
				record: { text: 'First line\nSecond line', createdAt: '2026-04-01T10:00:00Z' },
				embed: {
					$type: 'app.bsky.embed.images#view',
					images: [
						{
							thumb: 'https://cdn.bsky.app/t.jpg',
							fullsize: 'https://cdn.bsky.app/f.jpg',
							alt: 'Tram'
						}
					]
				},
				indexedAt: '2026-04-01T10:00:00Z'
			} as never
		});
		expect(post).toMatchObject({
			title: 'First line',
			excerpt: 'Second line',
			href: 'https://bsky.app/profile/river.example/post/abc',
			image: 'https://cdn.bsky.app/t.jpg',
			alt: 'Tram',
			byline: 'River'
		});
	});
});

describe('editing a connected section in place', () => {
	function editor() {
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
		ed.addList({ ...posts, presentation: 'grid' });
		const id = ed.content[0].id;
		const node = () => ed.find(id)!.node as PageNode;
		return { ed, node };
	}
	it('changes the page at once, keeps the layout and undoes in one step', () => {
		const { ed, node } = editor();
		const before = node();
		expect(
			ed.editFeed(node(), withSource(readFeed(node())!, 0, { authorDid: other }))
		).toBeUndefined();
		expect(readFeed(node())).toMatchObject({
			presentation: 'grid',
			sources: [{ authorDid: other }]
		});
		ed.undo();
		expect(node()).toEqual(before);
	});
	it('joins repeated stepper presses into one Undo step', () => {
		const { ed, node } = editor();
		for (const n of [6, 7, 8]) ed.editFeed(node(), withCount(readFeed(node())!, 0, n), 'count:0');
		expect(readFeed(node())!.count).toBe(8);
		ed.undo();
		expect(readFeed(node())!.count).toBe(5);
	});
	it('changes presentation without regenerating the stored fallback, and back again', () => {
		const { ed, node } = editor();
		const original = node();
		for (const presentation of ['list', 'featured', 'grid'] as const)
			ed.editFeed(node(), { ...readFeed(node())!, presentation });
		expect(node().generatedChildren).toEqual(original.generatedChildren);
		expect(node().inputs).toEqual(original.inputs);
		expect(readFeed(node())).toEqual({ ...readFeed(original), presentation: 'grid' });
		expect(node()).toEqual(withFeed(original, readFeed(original)!));
	});
	it('refuses a stale target', () => {
		const { ed, node } = editor();
		const stale = node();
		ed.remove(stale.id);
		expect(ed.editFeed(stale, posts)).toBeTruthy();
	});
});
