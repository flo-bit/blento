import { expect, it } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { openEditor } from './document.ts';
import { cardOf, transfer } from './compose.ts';
import { elementOf } from './registry.ts';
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
	expect(ed.canChangeLayout(ed.section!, 'grid')).toBe(true);
	ed.setLayout(ed.section!, 'grid');
	expect(saved()).toEqual(feed);
	const placed = ed.find(id)!.node.placement;
	expect(placed).toMatchObject({ default: { width: 8 }, wide: { width: 4 } });
	ed.setLayout(ed.section!, 'links');
	expect(ed.find(id)!.node.placement).toBeUndefined();
	ed.undo();
	expect(ed.find(id)!.node.placement).toEqual(placed);
	ed.redo();
	expect(saved()).toEqual(feed);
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

it('reorders and transfers a feed without recreating the fallback as a legacy card', () => {
	const doc = newGuest();
	const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
	ed.start('links', 'pink', ['https://example.org']);
	ed.addFeedRow();
	const id = ed.selected!;
	ed.moveChild(ed.selectedNode!, -1);
	expect(ed.section!.children![0].id).toBe(id);
	const card = cardOf(ed, id)!;
	ed.addSection('grid');
	transfer(ed, card, { page: ed.open, section: ed.section!.id }, 'copy');
	const copy = ed.section!.children![0];
	expect(copy.id).not.toBe(id);
	expect(copy.placement).toBeDefined();
	expect(readFeed(copy)).toEqual(readFeed(card.node));
});

it.each(['publicationList', 'upcomingEvents'])(
	'opts a legacy %s into composition only on save',
	(kind) => {
		const doc = newGuest();
		const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
		ed.start('bento');
		ed.addElement(elementOf(kind)!);
		const node = ed.selectedNode!;
		const feed = ed.cardFeed(node)!;
		expect(feed.sources[0].kind).toBe(kind === 'publicationList' ? 'blog' : 'events');
		expect(ed.typeOf(node)?.cardType).toBe(kind);
		expect(ed.editFeed(node, feed)).toBeUndefined();
		expect(readFeed(ed.find(node.id)!.node)).toEqual(feed);
		ed.undo();
		expect(ed.find(node.id)!.node).toEqual(node);
	}
);
