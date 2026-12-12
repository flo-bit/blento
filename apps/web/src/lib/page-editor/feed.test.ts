import { expect, it } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { importTrial, newGuest } from './guest.ts';
import { readFeed, type Feed } from '../page/feed.ts';
import { layoutCode, readLayout } from '../page/layout-link.ts';

it('imports and publishes a live row beside an authored link without gifting its sources', async () => {
	const trial = newGuest();
	const ed = new EditorState(openEditor(new FakeRepo(trial.did).host(), trial), async () => trial);
	ed.start('links', 'pink', ['https://example.org']);
	const original = ed.section!.children![0];
	ed.addFeedRow();
	const id = ed.selected!;
	const feed: Feed = {
		count: 9,
		sources: [
			{
				kind: 'blog',
				publication: 'at://did:plc:bbbbbbbbbbbbbbbbbbbbbbbb/site.standard.publication/press',
				count: 5
			},
			{ kind: 'events', count: 5 },
			{ kind: 'rss', url: 'https://example.org/news.xml', count: 3 }
		]
	};
	ed.editFeed(ed.selectedNode!, feed);
	const saved = () => readFeed(ed.find(id)!.node);
	expect(saved()).toEqual(feed);
	ed.undo();
	expect(saved()?.sources[0].kind).toBe('posts');
	ed.redo();
	expect(saved()).toEqual(feed);
	expect(ed.content).toHaveLength(1);
	expect(ed.canChangeLayout(ed.section!, 'grid')).toBe(false);
	expect(ed.section!.children![0]).toEqual(original);
	const recipe = JSON.stringify(readLayout(layoutCode(ed.sections, {})!));
	expect(recipe).not.toContain('news.xml');
	expect(recipe).not.toContain('site.standard.publication');
	const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const blank = blankDocument(owner, '3lcqwrgw7yy22');
	const repo = new FakeRepo(owner);
	const target = new EditorState(openEditor(repo.host(), blank), async () => blank);
	const draft = importTrial(ed.doc, blank);
	target.edit((current) => {
		current.site = draft.site;
		current.pages = draft.pages;
		current.tasks = draft.tasks;
	});
	await target.core.refreshWritable();
	expect((await target.core.save()).error).toBeFalsy();
	const sections = repo.records.get(`page.atmo.page/${target.open}`)!.value.sections as PageNode[];
	const rows = sections.find((n) => n.preset === 'links')!.children!;
	expect(rows).toHaveLength(2);
	expect(rows[0].content).toEqual(original.content);
	expect(readFeed(rows[1])).toEqual(feed);
	expect(rows[1].generatedChildren?.maxItems).toBe(5);
});
