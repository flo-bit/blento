import { expect, it } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { kindOf, openEditor } from './document.ts';
import { elementOf, elements, fits } from './registry.ts';
import { grainAddress } from '../page/cards/grain/grain.ts';
import type { Feed } from '../page/feed.ts';
import { integrationTarget, placement } from './placement.ts';
import { layouts } from './add-layouts.ts';

it('keeps retired layouts editable and duplicable but out of creation and conversions', () => {
	const ed = blank();
	for (const kind of [
		'canvas',
		'collage',
		'zine',
		'neighbors',
		'buttons',
		'guestbook',
		'webring',
		'now',
		'timeline'
	] as const) {
		expect(layouts.map((entry) => entry.id)).not.toContain(kind);
		const id = ed.addSection(kind === 'canvas' ? 'grid' : 'links', kind);
		const current = () => ed.find(id)!.node;
		ed.setSectionLook(current(), { name: 'Saved' });
		const copy = ed.transferSection(current())!;
		expect(kindOf(ed.find(copy)!.node)).toBe(kind);
		expect(ed.sectionName(ed.find(copy)!.node)).toBe('Saved');
		ed.undo();
		expect(ed.find(copy)).toBeFalsy();
		ed.redo();
		expect(kindOf(ed.find(copy)!.node)).toBe(kind);
	}
	const grid = ed.find(ed.addSection('grid'))!.node;
	expect(ed.canChangeLayout(grid, 'collage')).toBe(false);
});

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
		ed.setBlock(ed.section!, { layout: 'Masonry' });
		ed.currentId = entry === 'local' ? gallery : null;
		ed.beginAdd(entry, entry === 'seam' ? ed.find(cover)!.node : undefined);
		if (entry === 'local') {
			expect(ed.fitting).toContain(elementOf('link'));
			expect(link(ed)).toHaveProperty('id');
			expect(ed.find(ed.selected!)?.parent?.id).toBe(gallery);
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
	ed.addSection('links', 'now');
	ed.beginAdd();
	expect(ed.addElement(elementOf('clock')!)).toHaveProperty('error');
	ed.endAdd();
	ed.currentId = null;
	ed.beginAdd();
	expect(ed.addElement(elementOf('clock')!)).toHaveProperty('id');
	expect(ed.content.map(kindOf)).toEqual(['now', 'card']);
});
it('shares app eligibility between browsing and explicit drops without losing slot or implicit rules', () => {
	const ed = blank();
	ed.addSection('links', 'gallery');
	ed.setBlock(ed.section!, { layout: 'Justified' });
	const gallery = ed.content[0];
	const explicit = integrationTarget(ed, placement(ed, 'local', gallery));
	ed.beginAdd();
	const clicked = integrationTarget(ed, ed.insertion);
	for (const target of [explicit, clicked]) {
		expect(target.kind).toBe('tile');
		expect(target.feeds).toBe(true);
		expect(ed.fitting).toEqual(elements.filter((entry) => fits('grid', entry)));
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
it('inserts a carousel batch between existing slides in order, as one undo step', () => {
	const ed = blank();
	const id = ed.addSection('links', 'carousel');
	const section = () => ed.find(id)!.node;
	const urls = ['one', 'two', 'three', 'four'].map((name) => `https://example.org/${name}`);
	ed.beginAdd('local', section(), { section: id, index: 0 });
	expect(ed.addFromUrls([urls[0], urls[3]])).toHaveProperty('id');
	const before = section();
	ed.beginAdd('local', before, { section: id, index: 1 });
	expect(ed.addFromUrls(urls.slice(1, 3))).toHaveProperty('id');
	const order = () => section().children!.map((n) => ed.settingsOf(n).href);
	expect(order()).toEqual(urls);
	ed.undo();
	expect(section()).toEqual(before);
	ed.redo();
	expect(order()).toEqual(urls);
});

it('Lists accept ordinary profile links and groups, not standalone large icons', () => {
	const ed = blank();
	const id = ed.addSection('links');
	const section = () => ed.find(id)!.node;
	const single = elementOf('bigsocial')!;
	const group = elements.find((e) => e.type.type === 'social-icons')!;
	const href = 'https://www.instagram.com/sol.example';
	ed.beginAdd('local', section());
	expect(ed.fitting).not.toContain(single);
	expect(ed.addElement(single, { href, platform: 'instagram' })).toHaveProperty('error');
	expect(ed.detect(href)?.element).toBe(elementOf('link'));
	expect(ed.addFromUrl(href)).toHaveProperty('id');
	ed.beginAdd('local', section());
	expect(ed.addElement(group, { href })).toHaveProperty('id');
	ed.endAdd();
	const row = ed.selectedNode!;
	expect(ed.setSocialShape(row, 'single')).toBeTruthy();
	ed.moveChild(row, -1);
	expect(section().children![0].id).toBe(row.id);
	ed.setLayout(section(), 'grid');
	expect(ed.canChangeLayout(section(), 'links')).toBe(true);
	expect(ed.setSocialShape(section().children![0], 'single')).toBeUndefined();
	expect(ed.canChangeLayout(section(), 'links')).toBe(false);
	ed.setLayout(section(), 'carousel');
	expect(kindOf(section())).toBe('carousel');
	expect(ed.canChangeLayout(section(), 'links')).toBe(false);
});

it.each(['grid', 'links', 'carousel'] as const)(
	'all Gallery presentations preserve non-photo feeds on converting %s',
	(layout) => {
		const ed = blank();
		const id = layout === 'grid' ? ed.addSection('grid') : ed.addSection('links', layout);
		const section = () => ed.find(id)!.node;
		const empty = section();
		const sources: Feed['sources'] = [
			{ kind: 'rss', url: href, count: 2 },
			{ kind: 'posts', count: 2 },
			{ kind: 'events', count: 2 },
			{ kind: 'blog', count: 2 }
		];
		for (const batch of [
			...sources.map((source) => [source]),
			[{ kind: 'posts' as const, mediaOnly: true, count: 2 }, sources[0]]
		]) {
			ed.beginAdd('local', section());
			expect(ed.addFeedRow({ sources: batch, count: 2 })).toHaveProperty('id');
			ed.endAdd();
			const before = ed.doc;
			for (const mode of ['Masonry', 'Justified', 'Filmstrip', 'Slideshow'] as const) {
				expect(ed.canChangeLayout(section(), 'gallery', mode)).toBe(true);
				ed.setLayout(section(), 'gallery', mode);
				expect(kindOf(section())).toBe('gallery');
				expect(ed.cardFeed(section().children![0])?.sources).toEqual(batch);
				ed.undo();
				expect(ed.doc).toEqual(before);
			}
			ed.setLayout(empty, 'gallery');
			expect(ed.doc).toEqual(before);
			const saved = section();
			ed.setLayout(saved, 'gallery');
			expect(kindOf(section())).toBe('gallery');
			expect(ed.cardFeed(section().children![0])?.sources).toEqual(
				ed.cardFeed(saved.children![0])?.sources
			);
			expect(ed.setBlock(section(), { layout: 'Masonry' })).toBe(true);
			ed.undo();
			ed.undo();
			expect(section()).toEqual(saved);
			ed.undo();
			expect(section()).toEqual(empty);
		}
	}
);

it('converts manual images, photo feeds and Grain together without losing their order or upload tasks', () => {
	const ed = blank();
	const id = ed.addSection('grid');
	const section = () => ed.find(id)!.node;
	ed.beginAdd('local', section());
	expect(ed.addElement(elementOf('image')!, { image: href, alt: 'Manual' })).toHaveProperty('id');
	ed.beginAdd('local', section());
	expect(
		ed.addFeedRow({
			sources: [{ kind: 'posts', count: 5, mediaOnly: true, photosOnly: true }],
			count: 5
		})
	).toHaveProperty('id');
	ed.beginAdd('local', section());
	expect(
		ed.addElement(
			elementOf('grain-gallery')!,
			grainAddress(`at://${ed.did}/social.grain.gallery/album`)!
		)
	).toHaveProperty('id');
	ed.endAdd();
	const before = section();
	const tasks = ed.doc.tasks;
	expect(tasks).toHaveLength(1);
	expect(ed.canChangeLayout(before, 'gallery')).toBe(true);
	ed.setLayout(before, 'gallery');
	expect(kindOf(section())).toBe('gallery');
	expect(section().children).toEqual(
		before.children!.map((child) => ({ ...child, placement: undefined }))
	);
	expect(ed.doc.tasks).toEqual(tasks);
	ed.undo();
	expect(section()).toEqual(before);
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
