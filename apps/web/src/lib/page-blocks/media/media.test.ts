import { describe, expect, it, vi } from 'vitest';
import { readCanvas } from '#lib/page/canvas.ts';
import { justified, preferences, stops } from './media.ts';
import { mediaRatio } from './items.ts';
import type { Leaf } from '#lib/page/types.ts';
import { upload, validImage } from './upload.ts';
import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { openEditor } from '#lib/page-editor/document.ts';
import { newGuest } from '#lib/page-editor/guest.ts';

describe('Media layouts', () => {
	it('only accepts portable integer dimensions for gallery boundaries', () => {
		expect(preferences({ gapPx: 0, stripHeight: 440, frameHeight: 65 })).toMatchObject({
			gapPx: 0,
			stripHeight: 440,
			frameHeight: 65
		});
		for (const options of [
			{ gapPx: -1, stripHeight: 99, frameHeight: 64 },
			{ gapPx: 41, stripHeight: 441, frameHeight: 151 },
			{ gapPx: 1.5, stripHeight: '140px', frameHeight: 100.1 }
		])
			expect(preferences(options)).toEqual(preferences({}));
	});
	it('does not interpret malformed display options as style, dimensions or behavior', () => {
		const bad = {
			columns: Infinity,
			gap: 'calc(1px)',
			shape: [],
			size: 2,
			layout: 'constructor',
			speed: 'instant',
			right: 'yes',
			dots: 0,
			rounded: {},
			zoom: null
		};
		expect(preferences(bad)).toEqual(preferences({}));
		expect(preferences({ columns: 1.75 }).columns).toBe(3);
		expect(preferences({ columns: 6, zoom: false, right: true })).toMatchObject({
			columns: 6,
			zoom: false,
			right: true
		});
	});
	it('fits a row exactly with a common height and avoids an orphaned portrait', () => {
		expect(justified([1, 1, 1, 1], 608, 2, 8)).toEqual([300, 300, 300, 300]);
		expect(justified([1, 1, 1, 0.5], 584, 3, 8)).toEqual([160, 160, 160, 80]);
		const sizes = justified([1.5, 1, 0.5], 620, 3, 10);
		expect(sizes).toEqual([300, 200, 100]);
		expect(justified([], 500, 3, 12)).toEqual([]);
	});
	it('uses a stable aspect for natural card frames without mistaking cover art for photos', () => {
		const ratio = (cardType: string, image?: string) =>
			mediaRatio({
				id: 'item',
				parent: 'item',
				leaf: { item: { cardType, cardData: { image } }, body: { kind: 'card' } } as Leaf
			});
		expect(ratio('video')).toBe(16 / 9);
		expect(ratio('youtubeVideo')).toBe(16 / 9);
		expect(ratio('event')).toBe(3 / 4);
		expect(ratio('link', 'cover.jpg')).toBe(4 / 3);
		for (const type of ['mapLocation', 'plyr-fm-collection', 'clock'])
			expect(ratio(type, 'cover.jpg')).toBe(1);
		expect(ratio('link')).toBe(1);
	});
	for (const kind of ['grid', 'canvas'] as const)
		it(`adds a batch to the captured ${kind} in one step`, ({ onTestFinished }) => {
			const doc = newGuest();
			const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
			ed.start('bento');
			const id = kind === 'grid' ? ed.content[0].id : ed.addSection('grid', 'canvas');
			const section = () => ed.find(id)!.node;
			const before = ed.page.value;
			const file = new File(['photo'], 'trip.png', { type: 'image/png' });
			ed.beginAdd('local', section());
			upload(ed, section(), [file, file]);
			ed.endAdd();
			const tasks = ed.doc.tasks;
			onTestFinished(() => {
				for (const task of tasks) if (task.kind === 'uploadImage') URL.revokeObjectURL(task.url);
			});
			expect(tasks).toHaveLength(2);
			expect(section().children?.map((node) => node.id)).toEqual(tasks.map((task) => task.node));
			if (kind === 'canvas') {
				const [a, b] = readCanvas(section()).scene.objects;
				expect(b.x).toBeGreaterThan(a.x + a.width);
			}
			ed.undo();
			expect(ed.page.value).toEqual(before);
			expect(ed.doc.tasks).toHaveLength(0);
			ed.redo();
			expect(ed.doc.tasks).toEqual(tasks);
		});
	it('inserts a List batch at its captured gap, retaining earlier uploads and rolling back failures', ({
		onTestFinished
	}) => {
		const doc = newGuest();
		const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
		ed.start('bento');
		const id = ed.addSection('links');
		const list = () => ed.find(id)!.node;
		const file = new File(['photo'], 'trip.png', { type: 'image/png' });
		ed.addImageFile(file);
		ed.addImageFile(file);
		const [first, last] = list().children!;
		const before = ed.page.value;
		const tasks = ed.doc.tasks;
		ed.beginAdd('local', list(), { section: id, index: 1 });
		ed.currentId = ed.content[0].id;
		const insert = ed.addNode.bind(ed);
		const spy = vi
			.spyOn(ed, 'addNode')
			.mockImplementationOnce(insert)
			.mockReturnValueOnce({ error: 'Could not add that image.' });
		upload(ed, list(), [file, file]);
		spy.mockRestore();
		expect(ed.note?.text).toBe('Could not add that image.');
		expect(ed.page.value).toEqual(before);
		expect(ed.doc.tasks).toEqual(tasks);
		ed.endAdd();
		ed.beginAdd('local', list(), { section: id, index: 1 });
		ed.currentId = ed.content[0].id;
		upload(ed, list(), [file, file]);
		ed.endAdd();
		const pending = ed.doc.tasks;
		onTestFinished(() => {
			for (const task of pending) if (task.kind === 'uploadImage') URL.revokeObjectURL(task.url);
		});
		expect(pending).toHaveLength(4);
		expect(list().children?.map((node) => node.id)).toEqual([
			first.id,
			pending[2].node,
			pending[3].node,
			last.id
		]);
		expect(ed.content[0].children).toHaveLength(0);
		ed.undo();
		expect(ed.page.value).toEqual(before);
		expect(ed.doc.tasks).toEqual(tasks);
		ed.redo();
		expect(ed.doc.tasks).toEqual(pending);
	});
	it('keeps only reachable snap points', () => {
		expect(stops([0, 202, 404, 606], 302)).toEqual([0, 202, 302]);
		expect(stops([0, 202, 404], 0)).toEqual([0]);
	});
	it('retains existing upload tasks through another batch, reorder, undo and removal', ({
		onTestFinished
	}) => {
		const doc = newGuest();
		const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
		ed.start('bento');
		ed.addSection('links', 'gallery');
		const section = () => ed.content.find((section) => section.preset === 'gallery')!;
		const ids = () => section().children!.map((child) => child.id);
		const file = new File(['photo'], 'trip.png', { type: 'image/png' });
		upload(ed, section(), [file]);
		const [first] = ids();
		upload(ed, section(), [file, file]);
		const [, second, third] = ids();
		const tasks = ed.doc.tasks;
		onTestFinished(() => {
			for (const t of tasks) if (t.kind === 'uploadImage') URL.revokeObjectURL(t.url);
		});
		expect(tasks.map((task) => task.node)).toEqual([first, second, third]);
		ed.undo();
		expect(ids()).toEqual([first]);
		expect(ed.doc.tasks).toHaveLength(1);
		ed.redo();
		expect(ed.doc.tasks).toEqual(tasks);
		ed.moveChild(section().children![0], 2);
		expect(ids()).toEqual([second, third, first]);
		ed.setBlock(section(), { layout: 'Masonry' });
		expect(ed.doc.tasks).toHaveLength(3);
		ed.remove(second);
		expect(ed.doc.tasks.map((task) => task.node).sort()).toEqual([first, third].sort());
	});
	it('checks size and type before creating tasks', () => {
		const file = (type: string, size: number) => ({ type, size }) as File;
		expect(validImage(file('image/png', 1))).toBe(true);
		expect(validImage(file('image/png', 11 * 1024 * 1024))).toBe(false);
		expect(validImage(file('image/png', 0))).toBe(false);
		expect(validImage(file('text/html', 1))).toBe(false);
	});
});
