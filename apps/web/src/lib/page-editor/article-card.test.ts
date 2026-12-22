import { it, expect } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { leafOf } from './bridge.ts';
import { elementOf } from './registry.ts';
import { articleSettings } from './article-card.ts';

const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const document = `at://${owner}/site.standard.document/note`;
const first = {
	href: 'https://garden.example/note',
	title: 'Spring',
	description: 'Seeds',
	image: 'https://garden.example/cover.jpg'
};
const second = {
	href: 'https://notes.substack.com/p/autumn',
	title: 'Autumn',
	description: 'Harvest'
};

it.each([true, false])(
	'round trips and replaces an article in place (native first: %s)',
	async (native) => {
		const repo = new FakeRepo(owner);
		const host = repo.host();
		host.drafts = memoryDraftStore();
		const open = () => {
			const doc = blankDocument(owner, '3lcqwrgw7yy22');
			return new EditorState(openEditor(host, doc), async () => doc);
		};
		const ed = open();
		ed.start('bento');
		ed.addElement(elementOf('link')!, articleSettings({ ...first, ...(native && { document }) }));
		const id = ed.selected!;
		const node = () => ed.find(id)!.node;
		const data = () => leafOf(node(), ed.doc, undefined, undefined)?.item.cardData;
		expect(data()).toMatchObject({ ...first, article: true, look: 'editorial' });
		ed.setCardColor(node(), 'accent');
		ed.setLabel(node(), 'Reading');
		for (const step of ['undo', 'undo', 'redo', 'redo'] as const) {
			ed[step]();
			expect(data()?.image).toBe(first.image);
		}
		expect(node().content?.$type).toBe(
			native ? 'page.atmo.content#recordRef' : 'page.atmo.content#link'
		);
		expect(validateRecord(ed.page.value)).toEqual([]);
		expect(ed.editCard(node(), { ...ed.settingsOf(node()), title: 'My pick' })).toBeUndefined();
		const before = node();
		expect(
			ed.editCard(before, articleSettings({ ...second, ...(!native && { document }) })!)
		).toBeUndefined();
		expect(node().placement).toEqual(before.placement);
		expect(data()).toMatchObject({ ...second, title: 'My pick' });
		expect(data()?.image).toBeUndefined();
		expect(ed.pageTasks.filter((t) => t.node === id)).toEqual([]);
		expect(validateRecord(ed.page.value)).toEqual([]);
		ed.undo();
		expect(node()).toEqual(before);
		expect(data()?.image).toEqual(first.image);
		ed.redo();
		await ed.core.drafts.flush();
		const restored = open();
		await restored.restoreDrafts();
		expect(restored.find(id)?.node).toEqual(node());
		expect(
			leafOf(restored.find(id)!.node, restored.doc, undefined, undefined)?.item.cardData
		).toMatchObject({
			...second,
			title: 'My pick'
		});
		await restored.core.refreshWritable();
		expect((await restored.core.save()).error).toBeFalsy();
		const record = repo.records.get(`page.atmo.page/${restored.open}`)!.value;
		expect(validateRecord(record)).toEqual([]);
		expect(JSON.stringify(record)).toContain('My pick');
		expect(JSON.stringify(record)).toContain(second.href);
		expect(JSON.stringify(record).includes(document)).toBe(!native);
	}
);

it('keeps a custom image and summary when switching to a native record and rejects stale changes', () => {
	const doc = blankDocument(owner, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(owner).host(), doc), async () => doc);
	ed.start('bento');
	ed.addElement(elementOf('link')!, articleSettings(first));
	const id = ed.selected!;
	const current = () => ed.find(id)!.node;
	const original = current();
	const image = 'data:image/png;base64,AAAA';
	ed.imageChanges.begin(original).commitLink(image);
	expect(ed.editCard(original, articleSettings(second)!)).toContain('changed');
	ed.editCard(current(), { ...ed.settingsOf(current()), description: 'My review' });
	ed.editCard(current(), articleSettings({ ...second, document })!);
	expect(ed.settingsOf(current())).toMatchObject({
		title: second.title,
		description: 'My review',
		image
	});
	expect(ed.pageTasks.filter((t) => t.node === id)).toMatchObject([
		{ field: 'fallback.image', url: image }
	]);
});

it('offers a readable fallback without saving private addresses', () => {
	expect(articleSettings({ href: first.href })).toMatchObject({ title: 'garden.example' });
	expect(articleSettings({ ...first, href: first.href + '?token=private' })).toBeUndefined();
	expect(articleSettings({ ...first, image: first.image + '?sig=private' })?.image).toBeUndefined();
});
