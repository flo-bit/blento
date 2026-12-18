import { expect, it } from 'vitest';
import { validateRecord, type PageNode } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo, locate, pageOf } from '@atmo-dev/kit/page-editor/core';
import { cloneObjects, createEditor, finishInk, makeObject } from '@atmo-dev/canvas/data';
import {
	idOf,
	isCanvas,
	readCanvas,
	refOf,
	withCanvas,
	writeCanvas,
	type CanvasOptions
} from '../page/canvas.ts';
import { pageSections } from '../page/layout.ts';
import { createCardRegistry } from '../page/registry.ts';
import { bridgeCards } from '../page/bridge/cards.ts';
import { SectionHistory } from './canvas-history.ts';
import { openEditor, sectionsOf } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { elements, registry } from './registry.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const numbers = (value: unknown) => {
	const out: number[] = [];
	JSON.stringify(value, (_, v) => (typeof v === 'number' && out.push(v), v));
	return out;
};

async function setup() {
	const repo = new FakeRepo(did);
	const host = repo.host();
	host.cards = registry;
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(host, doc), async () => doc);
	ed.start('bento');
	const id = ed.addSection('grid', 'canvas');
	const text = elements.find((entry) => entry.type.cardType === 'text')!;
	const link = elements.find((entry) => entry.type.cardType === 'link')!;
	ed.currentId = id;
	const a = ed.addElement(text, { text: 'Hello' });
	ed.currentId = id;
	const b = ed.addElement(link, { href: 'https://atproto.com/' });
	if (!('id' in a) || !('id' in b)) throw new Error('cards');
	const section = () => ed.find(id)!.node;
	return { repo, ed, id, section, cards: [a.id, b.id] };
}

it('stores a scene as integers, keeps unknown fields and objects, and reads it back', () => {
	const section = {
		id: 's',
		kind: 'container',
		preset: 'canvas',
		children: [{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'x' } }],
		style: {
			canvas: {
				version: 1,
				future: { keep: true },
				objects: [
					{
						id: 'card-a',
						kind: 'host',
						ref: 'a',
						x: 10,
						y: 20,
						width: 200,
						height: 100,
						extra: 'kept'
					},
					{ id: 'card-gone', kind: 'host', ref: 'gone', x: 0, y: 0, width: 10, height: 10 },
					{ id: 'z', kind: 'hologram', x: 0, y: 0 }
				]
			}
		}
	} as unknown as PageNode;
	const state = readCanvas(section);
	expect(state.scene.objects.map((o) => o.id)).toEqual(['card-a']);
	expect(state.scene.objects[0]).toMatchObject({ extra: 'kept' });
	expect(state.kept).toEqual([{ id: 'z', kind: 'hologram', x: 0, y: 0 }]);

	const ink = finishInk(
		[
			[0.25, 0.5, 0.33],
			[10.75, 4.125, 0.5]
		],
		6,
		'#18181b',
		true
	);
	const scene = { ...state.scene, objects: [...state.scene.objects, { ...ink, rotation: 12.6 }] };
	const options: CanvasOptions = {
		surface: { kind: 'fixed', width: 1200, height: 800 },
		home: { x: 0.4, y: 10, width: 640.6, height: 480 }
	};
	const stored = writeCanvas(
		(section.style as { canvas?: unknown }).canvas,
		scene,
		options,
		state.kept
	);
	expect(numbers(stored).every(Number.isInteger)).toBe(true);
	expect(stored).toMatchObject({ future: { keep: true }, version: 1 });
	const back = readCanvas(withCanvas(section, stored));
	expect(back.options).toEqual({
		surface: { kind: 'fixed', width: 1200, height: 800 },
		home: { x: 0, y: 10, width: 641, height: 480 }
	});
	expect(back.kept).toEqual(state.kept);
	const drawn = back.scene.objects.find((o) => o.kind === 'draw')!;
	expect(drawn.kind === 'draw' && drawn.points[1][0]).toBeCloseTo(ink.points[1][0], 1);
	expect(drawn.kind === 'draw' && drawn.points[0][2]).toBeCloseTo(0.33, 2);
	expect(drawn.rotation).toBe(13);
	expect(back.scene.artboard).toMatchObject({ width: 1200, height: 800 });
});

it('places a card without a stored placement from its grid cell, once', () => {
	const section = {
		id: 's',
		preset: 'canvas',
		children: [
			{
				id: 'a',
				placement: {
					$type: 'page.atmo.placement#gridCell',
					default: { x: 0, y: 0, width: 4, height: 4 },
					wide: { x: 2, y: 1, width: 2, height: 2 }
				}
			},
			{ id: 'b.with:colon' }
		]
	};
	const { scene } = readCanvas(section);
	expect(scene.objects).toHaveLength(2);
	expect(scene.objects[0]).toMatchObject({ kind: 'host', ref: 'a', x: 208, y: 108 });
	const ref = refOf('b.with:colon');
	expect(ref).not.toBe('b.with:colon');
	expect(idOf(ref)).toBe('b.with:colon');
	expect(scene.objects[1]).toMatchObject({ kind: 'host', ref });
});

it('adds cards onto the canvas, moves them with one Undo step, and publishes a valid record', async () => {
	const { repo, ed, section, cards } = await setup();
	expect(readCanvas(section()).scene.objects.map((o) => o.kind === 'host' && o.ref)).toEqual(cards);

	const history = new SectionHistory(ed, section().id);
	const editor = createEditor({ history });
	const before = history.current.objects[0];
	editor.select([before.id]);
	editor.nudge(37, 0);
	expect(history.current.objects[0].x).toBe(before.x + 37);
	// The page's Undo is Canvas's Undo.
	ed.undo();
	expect(history.current.objects[0].x).toBe(before.x);
	ed.redo();
	expect(history.current.objects[0].x).toBe(before.x + 37);

	// Native objects go through the same history.
	editor.insert([{ ...makeObject('rectangle', 10.5, 20.25), id: 'box' }]);
	expect(readCanvas(section()).scene.objects.some((o) => o.id === 'box')).toBe(true);

	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	const record = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
	expect(validateRecord(record)).toEqual([]);
	expect(numbers(record).every(Number.isInteger)).toBe(true);

	// Read back as the published page reads it: one grid, each card once, the scene kept.
	const bridge = bridgeCards({
		did,
		todo: [],
		platformHex: () => undefined,
		detectPlatform: () => null,
		view: () => import('#lib/atmo/view/Bridged.svelte')
	});
	const [view] = pageSections((record.sections as never[]).slice(-1), {
		cards: createCardRegistry(bridge.types),
		leaf: bridge.leaf,
		fallback: bridge.leaf
	});
	expect(view).toMatchObject({ type: 'grid', sectionKind: 'canvas' });
	if (view.type !== 'grid') throw new Error('grid');
	expect(view.children.map((leaf) => leaf.id)).toEqual(cards);
	expect(
		readCanvas({ id: view.id, style: { canvas: view.canvas } }, view.children).scene.objects
	).toHaveLength(3);
	editor.destroy();
	history.destroy();
});

it('gives a copied placement its own card, and deleting a placement deletes its card', async () => {
	const { ed, section, cards } = await setup();
	const history = new SectionHistory(ed, section().id);
	const editor = createEditor({ history });
	const first = history.current.objects.find((o) => o.kind === 'host' && o.ref === cards[0])!;
	editor.select([first.id]);
	editor.duplicate();
	const children = section().children!;
	expect(children).toHaveLength(3);
	const copy = children.find((child) => !cards.includes(child.id))!;
	expect(copy.content).toEqual(children.find((child) => child.id === cards[0])!.content);
	const refs = readCanvas(section()).scene.objects.flatMap((o) =>
		o.kind === 'host' ? [o.ref] : []
	);
	expect(new Set(refs).size).toBe(refs.length);
	expect(refs).toContain(copy.id);

	// A copy pasted from outside the editor keeps one placement per card as well.
	const pasted = cloneObjects([first]);
	editor.insert(pasted);
	expect(section().children).toHaveLength(4);

	editor.select([first.id]);
	editor.remove();
	expect(section().children!.map((child) => child.id)).not.toContain(cards[0]);
	ed.undo();
	expect(section().children!.map((child) => child.id)).toContain(cards[0]);

	// Deleting from the page (card settings, Delete key) takes the placement too.
	ed.remove(cards[1]);
	expect(
		readCanvas(section()).scene.objects.some((o) => o.kind === 'host' && o.ref === cards[1])
	).toBe(false);
	editor.destroy();
	history.destroy();
});

it('leaves an existing endless board as it is', async () => {
	const { section } = await setup();
	const board = {
		id: 'b',
		kind: 'container',
		preset: 'grid',
		layout: {
			$type: 'page.atmo.layout#grid',
			default: { columns: 8 },
			wide: { columns: 8 },
			rows: 'square'
		},
		style: { board: { version: 1 } },
		children: []
	};
	expect(readCanvas(board).scene.objects).toEqual([]);
	expect(section().preset).toBe('canvas');
});

it('keeps two pages with a same-named Canvas apart, even for a stale editor', async () => {
	const { ed, section, cards } = await setup();
	const first = ed.open;
	const history = new SectionHistory(ed, section().id);
	const editor = createEditor({ history });
	const other = ed.addPage('About')!;
	ed.openPage(other);
	const id = ed.addSection('grid', 'canvas');
	const text = elements.find((entry) => entry.type.cardType === 'text')!;
	ed.currentId = id;
	ed.addElement(text, { text: 'About me' });
	const aboutNode = () => ed.find(id)!.node;
	const aboutBefore = structuredClone(aboutNode());

	// The first page's editor still exists: its commits must reach only the first page.
	editor.selectAll();
	editor.nudge(10, 0);
	expect(aboutNode()).toEqual(aboutBefore);
	history.setOptions({ ...history.state.options, home: { x: 0, y: 0, width: 400, height: 300 } });
	expect(aboutNode()).toEqual(aboutBefore);
	const firstSection = locate(ed.doc, first, id)?.node;
	expect(firstSection?.children?.map((child) => child.id)).toEqual(cards);
	editor.destroy();
	history.destroy();
});

it('copies a Canvas to another page with its arrangement following new card ids', async () => {
	const { ed, section, cards } = await setup();
	const before = readCanvas(section()).scene.objects.filter((o) => o.kind === 'host');
	const other = ed.addPage('Copy')!;
	ed.openPage(other);
	const id = ed.addSection('grid', 'canvas');
	ed.currentId = id;
	ed.addElement(
		elements.find((entry) => entry.type.cardType === 'text')!,
		{ text: 'Taken' }
	);
	const taken = ed.find(id)!.node.children!.map((child) => child.id);
	ed.openPage(ed.doc.pages[0].rkey);
	const source = section();
	ed.transferSection(
		source,
		ed.pages.find((page) => page.rkey === other)
	);
	const copied = sectionsOf(pageOf(ed.doc, other)!).find(
		(node) => node.id !== id && isCanvas(node)
	)!;
	const ids = copied.children!.map((child) => child.id);
	expect(ids.some((child) => taken.includes(child))).toBe(false);
	const after = readCanvas(copied).scene.objects.filter((o) => o.kind === 'host');
	expect(after.map((o) => o.kind === 'host' && idOf(o.ref))).toEqual(ids);
	expect(after.map(({ x, y }) => [x, y])).toEqual(before.map(({ x, y }) => [x, y]));
	expect(cards).toHaveLength(2);
});

it('gives a duplicated card a grid cell of its own for readers without Canvas', async () => {
	const { ed, section, cards } = await setup();
	const history = new SectionHistory(ed, section().id);
	const editor = createEditor({ history });
	const first = history.current.objects.find((o) => o.kind === 'host' && o.ref === cards[0])!;
	editor.select([first.id]);
	editor.duplicate();
	const cells = section().children!.map((child) => {
		const wide = (child.placement as unknown as { wide: Record<string, number> }).wide;
		return wide;
	});
	for (let i = 0; i < cells.length; i++)
		for (let j = i + 1; j < cells.length; j++) {
			const [a, b] = [cells[i], cells[j]];
			const hit =
				a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
			expect(hit, `${i} ${j}`).toBe(false);
		}
	editor.destroy();
	history.destroy();
});

it('never lets a scene from before a refresh drop a card or upload added since', async () => {
	const { ed, section, cards } = await setup();
	const history = new SectionHistory(ed, section().id);
	const editor = createEditor({ history });
	const old = history.current;

	// An image with a pending upload arrives from outside Canvas (the Add menu).
	ed.currentId = section().id;
	ed.addImageFile(new File(['image'], 'photo.png', { type: 'image/png' }));
	const image = section().children!.find((child) => !cards.includes(child.id))!;
	const hasUpload = () => ed.doc.tasks.some((task) => task.node === image.id);
	expect(hasUpload()).toBe(true);
	const ids = () => section().children!.map((child) => child.id);

	// The prior scene, replayed with one card less: refused, nothing lost.
	const stale = {
		...old,
		objects: old.objects.filter((o) => o.kind !== 'host' || o.ref !== cards[0])
	};
	expect(() => history.commit(stale)).toThrow();
	expect(ids()).toContain(image.id);
	expect(ids()).toContain(cards[0]);
	expect(hasUpload()).toBe(true);
	// Replayed unchanged it lacks the image, so it would drop it too: refused as well.
	expect(() => history.commit(old)).toThrow();
	expect(ids()).toContain(image.id);
	expect(hasUpload()).toBe(true);

	// The real controller paths still work on the current scene: draw, delete, undo.
	editor.setTool('draw');
	editor.pointerDown({ x: 10, y: 10, id: 1, type: 'mouse', pressure: 0.5, time: 0 });
	editor.pointerMove([{ x: 60, y: 40, id: 1, type: 'mouse', pressure: 0.5, time: 16 }]);
	editor.pointerUp({ x: 80, y: 50, id: 1, type: 'mouse', pressure: 0.5, time: 32 });
	expect(readCanvas(section()).scene.objects.some((o) => o.kind === 'draw')).toBe(true);
	const placement = history.current.objects.find((o) => o.kind === 'host' && o.ref === image.id)!;
	editor.setTool('select');
	editor.select([placement.id]);
	editor.remove();
	expect(ids()).not.toContain(image.id);
	expect(hasUpload()).toBe(false);
	ed.undo();
	expect(ids()).toContain(image.id);
	expect(hasUpload()).toBe(true);
	editor.destroy();
	history.destroy();
});
