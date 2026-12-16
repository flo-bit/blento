import type { PageNode } from '@atmo-dev/kit/page';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import { describe, expect, it } from 'vitest';
import recording from '../../../../../../packages/sources/test/recordings/feedPages.json';
import { suggested } from '#lib/page-editor/design/catalog.ts';
import { readFeed, withFeed, type FeedSource } from '#lib/page/feed.ts';
import { copyLayout } from './edit-draft.ts';
import { GITHUB, SITE } from './preview-content.ts';
import { feed, feedViews } from './preview-feed.ts';
import { homeDesigns } from './wobbly.ts';

const posts: FeedSource = { kind: 'posts', count: 3 };
const list = feed()[1];
const copy = async () => (await copyLayout('feed', suggested(homeDesigns[0]), SITE)).doc;

function reader(doc: PageDocument) {
	let preview = false;
	const home = doc.pages[0];
	const view = feedViews(
		() => doc,
		() => preview
	)[home.rkey];
	return (node?: PageNode, reading = true) => {
		preview = reading;
		home.value.sections = (node ? [node] : []) as typeof home.value.sections;
		const [section] = view.atmo.sections;
		return section?.type === 'leaf' && section.body.kind === 'list'
			? section.body.entries
			: undefined;
	};
}

describe('Feed', () => {
	it('stores only an editable owner query, and previews attributed native posts', async () => {
		const doc = await copy();
		expect(doc.pages).toHaveLength(1);
		const stored = doc.pages[0].value.sections![1] as PageNode;
		expect(readFeed(stored)).toEqual({ sources: [posts], count: 3 });
		expect(stored.inputs?.[0].source).toMatchObject({
			method: 'app.bsky.feed.getAuthorFeed',
			params: {
				actor: { $type: 'page.atmo.source#ownerDid' },
				filter: 'posts_no_replies',
				limit: 3
			}
		});
		expect(stored.generatedChildren?.binding).toMatchObject({ path: 'feed', view: 'post' });
		const saved = JSON.stringify(doc);
		const entries = reader(doc)(stored)!;
		// The first post advertises a stream starting in five minutes. Leave it out.
		const originals = recording.flatMap(({ body }) => body.feed.map(({ post }) => post)).slice(1);
		expect(entries).toHaveLength(3);
		entries.forEach((entry, i) => {
			if (entry.kind !== 'post') throw new Error('Expected a native post');
			const { author, record, uri, cid, indexedAt } = originals[i];
			expect(entry.showLogo).toBe(true);
			expect(entry.post).toEqual({
				uri,
				cid,
				indexedAt,
				author: { did: author.did, handle: author.handle, displayName: author.displayName },
				record: { text: record.text, createdAt: record.createdAt, facets: record.facets }
			});
			for (const text of [uri, cid, author.did, author.handle, record.text])
				expect(saved).not.toContain(text);
		});
	});

	it('leaves native source controls in edit mode, and respects both limits in Preview', async () => {
		const show = reader(await copy());
		expect(show(list, false)).toBeUndefined();
		expect(show(withFeed(list, { sources: [posts], count: 2 }))).toHaveLength(2);
		expect(show(withFeed(list, { sources: [{ ...posts, count: 1 }], count: 5 }))).toHaveLength(1);
	});

	it('drops samples for any other author, list, source, mix, stale query, or deletion', async () => {
		const show = reader(await copy());
		const rss: FeedSource = { kind: 'rss', url: `${GITHUB}/commits/main.atom`, count: 6 };
		const other = { ...posts, authorDid: 'did:web:example.org' };
		for (const sources of [
			[other],
			[rss],
			[posts, rss],
			[{ kind: 'blog', count: 3 } as FeedSource]
		]) {
			expect(show(withFeed(list, { sources, count: 6 }))).toBeUndefined();
		}
		const changed = withFeed(list, { sources: [other], count: 3 });
		expect(show({ ...list, inputs: changed.inputs })).toBeUndefined();
		expect(show({ ...list, style: changed.style })).toBeUndefined();
		expect(show({ ...list, id: 'another' })).toBeUndefined();
		expect(show()).toBeUndefined();
		expect(show(list)).toHaveLength(3);
	});
});
