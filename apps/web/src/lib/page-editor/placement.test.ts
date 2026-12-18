import { expect, it } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { kindOf, openEditor } from './document.ts';
import { elementOf, elements } from './registry.ts';
import { integrationTarget, placement } from './placement.ts';

const href = 'https://example.org/one';
function blank() {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc, true);
	ed.start('bento');
	ed.remove(ed.content[0].id);
	ed.currentId = null;
	return ed;
}
function link(ed: EditorState) {
	const result = ed.addElement(elementOf('link')!, { href });
	ed.endAdd();
	return result;
}
it('uses a List for the first two links, then distinguishes selected parent from page end', () => {
	const ed = blank();
	for (let i = 0; i < 2; i++) {
		ed.beginAdd();
		expect(link(ed)).toHaveProperty('id');
	}
	expect(ed.content.map(kindOf)).toEqual(['links']);
	expect(ed.content[0].children).toHaveLength(2);
	const grid = ed.addSection('grid');
	ed.beginAdd();
	link(ed);
	expect(ed.find(ed.selected!)?.parent?.id).toBe(grid);
	ed.beginAdd();
	ed.currentId = null;
	link(ed);
	expect(ed.find(grid)?.node.children).toHaveLength(2);
	ed.currentId = null;
	ed.beginAdd();
	link(ed);
	expect(ed.content.map(kindOf)).toEqual(['links', 'grid', 'card']);
	ed.undo();
	expect(ed.content.map(kindOf)).toEqual(['links', 'grid']);
});
it.each(['global', 'local', 'seam'] as const)(
	'a %s insertion never hunts for a compatible grid',
	(entry) => {
		const ed = blank();
		const cover = ed.addSection('links', 'hero');
		ed.addSection('grid');
		const gallery = ed.addSection('links', 'gallery');
		ed.currentId = entry === 'local' ? gallery : null;
		ed.beginAdd(entry, entry === 'seam' ? ed.find(cover)!.node : undefined);
		if (entry === 'local') {
			expect(ed.fitting).not.toContain(elementOf('link'));
			expect(link(ed)).toHaveProperty('error');
			expect(ed.content.map(kindOf)).toEqual(['hero', 'grid', 'gallery']);
		} else {
			expect(link(ed)).toHaveProperty('id');
			expect(ed.content.map(kindOf)).toEqual(
				entry === 'seam' ? ['hero', 'card', 'grid', 'gallery'] : ['hero', 'grid', 'gallery', 'card']
			);
		}
	}
);
it('only an implicit collection allows incompatible content to fall back', () => {
	const ed = blank();
	ed.addSection('links', 'gallery');
	ed.beginAdd();
	expect(link(ed)).toHaveProperty('error');
	ed.currentId = null;
	ed.beginAdd();
	expect(link(ed)).toHaveProperty('id');
	expect(ed.content.map(kindOf)).toEqual(['gallery', 'card']);
});
it('shares app eligibility between browsing and explicit drops without losing slot or implicit rules', () => {
	const ed = blank();
	ed.addSection('links', 'gallery');
	const gallery = ed.content[0];
	const explicit = integrationTarget(ed, placement(ed, 'local', gallery));
	ed.beginAdd();
	const clicked = integrationTarget(ed, ed.insertion);
	for (const target of [explicit, clicked]) {
		expect(target.kind).toBe('gallery');
		expect(target.feeds).toBe(false);
		expect(target.hasOwner).toBe(false);
		expect(elements.filter(target.accepts)).toEqual(ed.fitting);
	}
	ed.currentId = null;
	ed.beginAdd();
	const implicit = integrationTarget(ed, ed.insertion);
	expect(implicit.feeds).toBe(true);
	expect(implicit.accepts(elementOf('link')!)).toBe(true);
	ed.endAdd();
	ed.addSection('links', 'split');
	const section = ed.content[1];
	ed.beginAdd('local', section, {
		section: section.id,
		split: 'copy',
		page: ed.open,
		original: section
	});
	const split = integrationTarget(ed, ed.insertion);
	expect(split.kind).toBe('tile');
	expect(split.feeds).toBe(true);
	expect(elements.filter(split.accepts)).toEqual(ed.fitting);
});
it('refuses changed targets without a fallback or extra history entry', () => {
	const ed = blank();
	const id = ed.addSection('grid');
	ed.beginAdd();
	ed.remove(id);
	expect(link(ed)).toHaveProperty('error');
	expect(ed.content).toHaveLength(0);
	ed.undo();
	expect(ed.content.map(kindOf)).toEqual(['grid']);
});
