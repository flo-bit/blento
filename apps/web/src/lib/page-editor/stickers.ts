import { everyId, pasteFile, tasksOf } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { validImage } from '../page-blocks/media/upload.ts';
import { pin, type Pin } from '../page-blocks/stickers/records.ts';
import { STICKER, clamp, isSticker, readSticker, type Pose } from '../page/stickers.ts';
import type { EditorState } from './editor.svelte.ts';
import { settleSticker, stickerDrop } from './canvas/sticker-drag.ts';
import { tick } from 'svelte';

export function addSticker(ed: EditorState, source: File | Pin, y: number, x?: number) {
	const existing = ed.sections.filter(isSticker);
	if (existing.length >= 100) return ed.say('This page already has 100 stickers.');
	const id = `sticker-${crypto.randomUUID()}`;
	const page = ed.open;
	const ref = pin(source);
	const pose: Pose = {
		x: x === undefined ? 500 + [0, 100, -100, 175, -175][existing.length % 5] : clamp(x, 0, 1000),
		y: clamp(y, 16, 1000000),
		size: ed.arrangement === 'wide' ? 128 : 92,
		angle: 0
	};
	// Only a deliberate drop has a subject. A click lands mid-screen, on anything.
	const anchor = x === undefined ? undefined : stickerDrop(pose.x, pose.y);
	if (anchor) pose.anchor = anchor;
	const fields = {
		preset: STICKER,
		style: { sticker: { [ed.arrangement]: pose, ...(ref && { ref }) } }
	};
	let url: string | undefined;
	let node: PageNode;
	let tasks;
	if (ref) {
		node = {
			id,
			kind: 'leaf',
			content: {
				$type: 'page.atmo.content#link',
				uri: ref.uri as `at://${string}`,
				title: ref.alt || ref.name
			},
			...fields
		} as PageNode;
	} else {
		if (!(source instanceof File) || !validImage(source))
			return ed.say('Choose a PNG, JPEG, GIF, WebP or SVG up to 10 MB.');
		url = URL.createObjectURL(source);
		const call = pasteFile(ed.doc, source, url, { page, id });
		if (call?.name !== 'insertNode') {
			URL.revokeObjectURL(url);
			return ed.say('Could not add that image.');
		}
		node = { ...call.args.node, ...fields } as PageNode;
		tasks = call.args.tasks;
	}
	const result = ed.core.run('insertNode', { page, node, tasks });
	if ('error' in result) {
		if (url) URL.revokeObjectURL(url);
		return ed.say(result.error.message);
	}
	ed.select(id);
	if (typeof window !== 'undefined') void tick().then(() => settleSticker(id));
	return id;
}

export function setSticker(ed: EditorState, id: string, pose: Pose, key?: string) {
	const node = ed.find(id)?.node;
	if (!node || !readSticker(node)) return;
	const style = node.style as Record<string, unknown>;
	const sticker = { ...(style.sticker as Record<string, unknown>) };
	// Editing one pose must not strip future fields from it or the other device.
	const before = sticker[ed.arrangement] as Record<string, unknown> | undefined;
	const next = { ...before, ...pose };
	if (!pose.anchor) delete next.anchor;
	else if (before?.anchor && typeof before.anchor === 'object')
		next.anchor = { ...before.anchor, ...pose.anchor };
	if (!pose.behind) delete next.behind;
	sticker[ed.arrangement] = next;
	const args = {
		page: ed.open,
		node: { ...node, style: { ...style, sticker } } as PageNode,
		tasks: tasksOf(ed.doc, ed.page, everyId([node]))
	};
	const tx = key
		? ed.core.transaction({ key: `sticker:${ed.open}:${id}:${ed.arrangement}:${key}` })
		: undefined;
	const result = tx ? tx.run('replaceNode', args) : ed.core.run('replaceNode', args);
	tx?.commit();
	if ('error' in result) ed.say(result.error.message);
}
