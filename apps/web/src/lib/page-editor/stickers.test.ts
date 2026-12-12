import { expect, it, vi } from 'vitest';
import { resolveObjectURL } from 'node:buffer';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { importTrial, newGuest } from './guest.ts';
import { addSticker, setSticker } from './stickers.ts';
import { alignSticker } from './canvas/sticker-drag.ts';
import { forDevice, readSticker, position, place, stickerViews } from '../page/stickers.ts';
import { layoutCode } from '../page/layout-link.ts';
import { detectPlatform, platformsData } from '../page/platforms.ts';
import { bridgeCards } from '../page/bridge/cards.ts';

const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const ref = {
	uri: `at://${owner}/blue.moji.collection.item/sun`,
	cid: 'bafyrei' + 'a'.repeat(52),
	name: 'Sun',
	alt: 'Golden sun',
	rendition: { cid: 'bafkrei' + 'b'.repeat(52), mimeType: 'image/png' as const }
};
const page = { left: 0, top: 0, width: 1200, height: 2000 };
const point = { x: 390, y: 640 };
const card = { id: 'card', left: 200, top: 600, width: 200, height: 200 };
const pose = place({ x: 0, y: 0, size: 129, angle: -21, behind: true }, point, page, card);

it('pins relative to content and can unpin without jumping as content moves', () => {
	expect(position(pose, page, card)).toEqual(point);
	const moved = position(pose, page, { ...card, top: 130, width: 400 });
	expect(moved).toEqual({ x: 580, y: 170 });
	const free = place(pose, moved, page);
	expect(free.anchor).toBeUndefined();
	expect(position(free, page, card)).toEqual(moved);
	expect(position(pose, page)).toEqual(point);
});

it('snaps nearby centers and rotated edges, never distant cards or precision drags', () => {
	const targets = [{ ...card, card: true }];
	const near = { x: 298, y: 604 };
	expect(alignSticker(near, 100, 0, page, targets)).toMatchObject({
		point: { x: 300, y: 600 },
		x: { at: 300 },
		y: { at: 600 }
	});
	expect(alignSticker(near, 100, 0, page, targets, -1)).toEqual({ point: near });
	expect(alignSticker({ x: 298, y: 260 }, 100, 0, page, targets)).toEqual({
		point: { x: 298, y: 260 }
	});
	expect(alignSticker({ x: 271, y: 670 }, 100, 45, page, targets).point.x).toBeCloseTo(
		200 + 50 * Math.SQRT2
	);
	expect(alignSticker({ x: 602, y: 230 }, 100, 0, page, targets).x?.at).toBe(600);
});

it('retains future pose fields, but removes a pin on explicit unpin', () => {
	const trial = newGuest();
	const ed = new EditorState(openEditor(new FakeRepo(trial.did).host(), trial), async () => trial);
	ed.start('links');
	const id = addSticker(ed, ref, 220)!;
	const future = { ...pose, custom: 'future', anchor: { ...pose.anchor!, custom: 'future pin' } };
	setSticker(ed, id, future);
	setSticker(ed, id, { ...pose, size: 79 });
	expect(ed.find(id)!.node.style).toMatchObject({
		sticker: { wide: { custom: 'future', anchor: { custom: 'future pin' }, size: 79 } }
	});
	setSticker(ed, id, place(pose, point, page));
	expect(readSticker(ed.find(id)!.node)?.wide?.anchor).toBeUndefined();
});

it('validates external placement and requires exact pinned artwork identity', () => {
	const node = {
		id: 'decor',
		preset: 'page-sticker',
		kind: 'leaf',
		content: { $type: 'page.atmo.content#link', uri: ref.uri },
		style: { sticker: { wide: { x: 50, y: -40, size: 10000, angle: 5.2, behind: 'no' }, ref } }
	} as PageNode;
	expect(readSticker(node)?.wide).toEqual({ x: 50, y: 0, size: 480, angle: 0 });
	expect(
		readSticker({
			...node,
			content: { $type: 'page.atmo.content#link', uri: 'https://example.org' }
		})
	).toBeUndefined();
});

it('keeps stickers outside Simple content and layout gifts, with independent devices and no copied originals on first publish', async ({
	onTestFinished
}) => {
	const blobs = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const image = resolveObjectURL(String(input));
		if (!image) throw new Error('not a local image');
		return new Response(await image.arrayBuffer(), { headers: { 'Content-Type': image.type } });
	});
	onTestFinished(() => {
		blobs.mockRestore();
	});
	const trial = newGuest();
	const ed = new EditorState(openEditor(new FakeRepo(trial.did).host(), trial), async () => trial);
	ed.start('links');
	const code = layoutCode(ed.sections, {});
	const file = new File(
		[
			Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
				'base64'
			)
		],
		'daisy.png',
		{ type: 'image/png' }
	);
	const id = addSticker(ed, file, 260)!;
	const original = addSticker(ed, ref, 220)!;
	expect(ed.content).toHaveLength(1);
	expect(ed.several).toBe(false);
	expect(ed.section?.preset).toBe('links');
	expect(layoutCode(ed.sections, {})).toEqual(code);
	const read = () => readSticker(ed.find(id)!.node)!;
	setSticker(ed, id, pose);
	expect(forDevice(read(), 'default').size).toBe(93);
	ed.arrangement = 'default';
	const phone = { ...pose, size: 70, x: 800 };
	setSticker(ed, id, phone);
	expect(read()).toMatchObject({ wide: pose, default: phone });
	ed.remove(id);
	expect(ed.pageTasks).toHaveLength(0);
	ed.undo();
	expect(ed.pageTasks).toHaveLength(1);
	expect(read()).toMatchObject({ wide: pose, default: phone });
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
	const nodes = repo.records.get(`page.atmo.page/${target.open}`)!.value.sections as PageNode[];
	expect(JSON.stringify(nodes)).not.toContain('blob:');
	expect(nodes.find((n) => n.id === id)).toMatchObject({
		content: { $type: 'page.atmo.content#image' }
	});
	const bridge = bridgeCards({
		did: owner,
		todo: [],
		detectPlatform,
		platformHex: (key) => platformsData[key]?.hex,
		view: async () => {
			throw new Error('not used');
		}
	});
	const placed = stickerViews(nodes, bridge.leaf);
	expect(placed).toHaveLength(2);
	expect(placed.find((s) => s.leaf.id === id)).toMatchObject({ wide: pose, default: phone });
	expect(placed.find((s) => s.leaf.id === original)).toMatchObject({
		ref,
		leaf: { item: { cardData: { href: ref.uri } } }
	});
});
