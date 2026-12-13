import { describe, expect, it } from 'vitest';
import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { newGuest } from '#lib/page-editor/guest.ts';
import { openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { blockOptions, patchBlock } from '#lib/page/blocks.ts';
import { change, storedPieces } from './changes.ts';
import { readScene, paper, snap, spread, turn } from './scene.ts';

describe('Studio', () => {
	it('limits untrusted geometry and ignores duplicate keys and slots', () => {
		const p = {
			sheet: 'cover',
			key: 'a',
			kind: 'photo',
			slot: 0,
			x: NaN,
			y: -1,
			width: 1e9,
			angle: 3.74,
			color: 'url(x)'
		};
		const scene = readScene({
			pieces: [null, p, p, { ...p, key: 'b' }, { ...p, key: 'c', slot: 1, kind: 'script' }]
		});
		expect(scene.pieces).toHaveLength(1);
		expect(scene.pieces[0]).toMatchObject({
			x: 500,
			y: 0,
			width: 1800,
			angle: 4,
			color: '#27272a'
		});
		expect(paper({ ratio: 'constructor', paper: 'url(x)' }, true)).toMatchObject({
			ratio: 0.75,
			background: '#fcf7ed'
		});
		expect(snap(498.2, [500, 499], 4)).toEqual({ position: 499, guide: 499 });
		expect(turn(364.3)).toBe(4);
	});
	it('pairs only interiors and never pads a saved one-page or odd book', () => {
		expect(readScene({}, true).sheets).toEqual(['cover', 'left', 'right', 'back']);
		expect(readScene({ sheets: ['one'] }, true).sheets).toEqual(['one']);
		expect(readScene({ pieces: [] }, true).sheets).toEqual(['cover']);
		const sheets = ['A', 'B', 'C', 'D', 'E'];
		expect(sheets.map((_, i) => spread(sheets, i))).toEqual([
			['A'],
			['B', 'C'],
			['B', 'C'],
			['D'],
			['E']
		]);
	});
	it('preserves locked shapes, extensions and unknown child slots on writes', () => {
		const section = patchBlock(
			{ id: 's', kind: 'leaf' },
			{
				pieces: [
					{ key: 'a', sheet: 'cover', kind: 'heart', locked: true, custom: 42 },
					{ key: 'b', sheet: 'cover', kind: 'unrecognized', slot: 3 }
				]
			}
		);
		const scene = readScene(blockOptions(section));
		expect(storedPieces(section, scene.pieces, [1])).toMatchObject([
			{ key: 'a', locked: true, custom: 42 },
			{ key: 'b', kind: 'unrecognized', slot: 2 }
		]);
	});
	it('reuses a pinned sticker without copying artwork or queuing an upload', () => {
		const doc = newGuest();
		const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
		ed.start('scrapbook');
		const ref = {
			uri: 'at://did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/blue.moji.collection.item/sun',
			cid: `bafyrei${'b'.repeat(52)}`,
			alt: 'Summer',
			name: ':sun:',
			rendition: { cid: `bafkrei${'a'.repeat(52)}`, mimeType: 'image/png' as const }
		};
		const edit = () => change(ed, ed.content[0]);
		const scene = () => readScene(blockOptions(ed.content[0]));
		edit().add('cover', 'photo', undefined, undefined, ref);
		expect(ed.content[0].children?.[0].content).toMatchObject({ uri: ref.uri, title: 'Summer' });
		edit().add('cover', 'photo', undefined, undefined, ref);
		expect(scene().pieces.map((p) => p.sticker)).toEqual([ref, ref]);
		expect(ed.doc.tasks).toEqual([]);
		ed.undo();
		expect(scene().pieces).toHaveLength(1);
	});
	it('clones uploads and type, compacts slots, undoes page removal and transfers a whole zine', () => {
		const doc = newGuest();
		const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
		ed.start('bento');
		const id = ed.addSection('links', 'zine');
		const current = () => ed.find(id)!.node;
		const edit = () => change(ed, current());
		const scene = () => readScene(blockOptions(current()));
		const added = edit().addSpread('cover')!;
		const partner = scene().sheets[2];
		expect(scene().sheets).toEqual(['cover', added, partner, 'left', 'right', 'back']);
		edit().add(added, 'type');
		edit().text(scene().pieces[0], 'Inside');
		const file = new File(['fixture'], 'cutout.png', { type: 'image/png' });
		edit().add(partner, 'photo', file);
		edit().add('cover', 'type');
		edit().text(scene().pieces[2], 'Cover text');
		edit().add('back', 'photo', file);
		const uploads = ed.doc.tasks.filter((t) => t.kind === 'uploadImage');
		try {
			expect(uploads).toHaveLength(2);
			edit().alt(scene().pieces[1], 'Flower');
			edit().alt(scene().pieces[3], 'Flower');
			expect(
				ed.doc.tasks.filter((t) => t.kind === 'uploadImage' && t.alt === 'Flower')
			).toHaveLength(2);
			const original = scene();
			expect(readScene(JSON.parse(JSON.stringify(original)))).toEqual(original);
			expect(JSON.stringify(blockOptions(current()))).not.toContain('blob:');
			edit().drop(added, undefined, partner);
			expect(scene().sheets).toEqual(['cover', 'left', 'right', 'back']);
			expect(scene().pieces.map((p) => p.slot)).toEqual([0, 1]);
			expect(current().children?.[0].content).toMatchObject({ text: 'Cover text' });
			expect(ed.doc.tasks.filter((t) => t.kind === 'uploadImage')).toHaveLength(1);
			ed.undo();
			expect(scene()).toEqual(original);
			const copied = ed.transferSection(current())!;
			const copy = ed.find(copied)!.node;
			expect(readScene(blockOptions(copy))).toEqual(original);
			expect(copy.children?.[0].id).not.toBe(current().children?.[0].id);
			expect(
				new Set(ed.doc.tasks.filter((t) => t.kind === 'uploadImage').map((t) => t.node)).size
			).toBe(4);
		} finally {
			for (const upload of uploads) URL.revokeObjectURL(upload.url);
		}
	});
});
