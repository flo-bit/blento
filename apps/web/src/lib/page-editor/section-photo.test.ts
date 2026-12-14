import { it, expect, vi, onTestFinished } from 'vitest';
import { resolveObjectURL } from 'node:buffer';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { newGuest, importTrial } from './guest.ts';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { layoutCode } from '../page/layout-link.ts';
import { photoLook, photoViews, isSectionPhoto } from '../page/section-photo.ts';
import { photoFor, uploadPaper, adjustPaper } from './section-photo.ts';
import { splitPanel } from '../page/split.ts';
import { sectionLook } from '../page/section-look.ts';
import { bridgeCards } from '../page/bridge/cards.ts';
import { detectPlatform, platformsData } from '../page/platforms.ts';

it('keeps old Split panels until painting and undoes photo and panel together', () => {
	const doc = newGuest();
	const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
	ed.start('links');
	ed.setSeveral(true);
	const id = ed.addSection('links', 'split');
	const section = () => ed.find(id)!.node;
	ed.setBlock(section(), { tone: 'gradient' });
	ed.setSectionLook(section(), { width: 'narrow' });
	expect(splitPanel(section())).toBe('gradient');
	ed.setSectionLook(section(), { texture: 'grid' });
	expect(sectionLook(section())).toMatchObject({ surface: 'gradient', texture: 'grid' });
	expect(splitPanel(section())).toBeUndefined();
	ed.undo();
	ed.setSectionLook(section(), { surface: undefined });
	expect(splitPanel(section())).toBeUndefined();
	expect(sectionLook(section()).surface).toBeUndefined();
	ed.undo();
	const file = new File(['image'], 'paper.png', { type: 'image/png' });
	expect(uploadPaper(ed, section(), file)).toBeTruthy();
	expect(splitPanel(section())).toBeUndefined();
	expect(ed.pageTasks).toHaveLength(1);
	ed.undo();
	expect(splitPanel(section())).toBe('gradient');
	expect(sectionLook(section()).width).toBe('narrow');
	expect(photoFor(ed, id)).toBeUndefined();
	expect(ed.pageTasks).toHaveLength(0);
});

it('keeps the background with its section across replacement, duplication, moves, deletion and first publication', async () => {
	const blobs = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const blob = resolveObjectURL(String(input));
		if (!blob) throw new Error('not a local image');
		return new Response(await blob.arrayBuffer(), { headers: { 'Content-Type': blob.type } });
	});
	onTestFinished(() => {
		blobs.mockRestore();
	});
	const file = new File(
		[
			Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
				'base64'
			)
		],
		'paper.png',
		{ type: 'image/png' }
	);
	const doc = newGuest();
	const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
	ed.start('links');
	const id = ed.content[0].id;
	const before = layoutCode(ed.sections, {});
	const original = uploadPaper(ed, ed.content[0], file)!;
	expect(ed.several).toBe(false);
	expect(ed.content).toHaveLength(1);
	expect(photoLook(photoFor(ed, id)!)).toEqual({ target: id, ink: 'light', shade: 60 });
	adjustPaper(ed, photoFor(ed, id)!, { shade: 31, ink: 'dark' });
	ed.setImageFrame(photoFor(ed, id)!, { x: 100, y: 900, zoom: 180, ratio: 'original' });
	expect(layoutCode(ed.sections, {})).toBe(before);
	expect(uploadPaper(ed, ed.content[0], file)).toEqual(original);
	expect(ed.pageTasks).toHaveLength(1);
	expect(photoFor(ed, id)?.style).not.toHaveProperty('imageFrame');
	ed.undo();
	expect(photoFor(ed, id)?.style).toMatchObject({ imageFrame: { zoom: 180 } });
	const cloned = ed.transferSection(ed.content[0])!;
	expect(ed.pageTasks).toHaveLength(2);
	expect(photoFor(ed, cloned)!.id).not.toBe(original);
	ed.remove(cloned);
	expect(ed.pageTasks).toHaveLength(1);
	expect(photoFor(ed, cloned)).toBeUndefined();
	ed.undo();
	expect(ed.pageTasks).toHaveLength(2);
	const home = ed.open;
	const other = ed.addPage('Archive')!;
	ed.openPage(home);
	const moved = ed.transferSection(
		ed.find(cloned)!.node,
		ed.pages.find((p) => p.rkey === other)
	)!;
	expect(ed.pageTasks).toHaveLength(1);
	ed.openPage(other);
	expect(ed.pageTasks).toHaveLength(1);
	expect(photoLook(photoFor(ed, moved)!)).toEqual({ target: moved, ink: 'dark', shade: 31 });
	const blank = blankDocument('did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', '3lcqwrgw7yy22');
	const repo = new FakeRepo(blank.did);
	const target = new EditorState(openEditor(repo.host(), blank), async () => blank);
	const draft = importTrial(ed.doc, blank);
	target.edit((current) => {
		current.site = draft.site;
		current.pages = draft.pages;
		current.tasks = draft.tasks;
	});
	await target.core.refreshWritable();
	expect((await target.core.save()).error).toBeFalsy();
	const bridge = bridgeCards({
		did: blank.did,
		todo: [],
		detectPlatform,
		platformHex: (key) => platformsData[key]?.hex,
		view: async () => {
			throw new Error('not used');
		}
	});
	for (const page of target.pages) {
		const nodes = repo.records.get(`page.atmo.page/${page.rkey}`)!.value.sections as PageNode[];
		expect(JSON.stringify(nodes)).not.toContain('blob:');
		expect(nodes.filter(isSectionPhoto)).toHaveLength(1);
		const entry = [...photoViews(nodes, bridge.leaf).values()][0];
		expect(entry).toMatchObject({
			shade: 31,
			ink: 'dark',
			leaf: { item: { cardData: { imageFrame: { zoom: 180 } } } }
		});
		expect(nodes.some((n) => n.id === entry.target)).toBe(true);
	}
});
