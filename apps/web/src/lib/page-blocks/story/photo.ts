import { everyId, pasteFile, tasksOf } from '@atmo-dev/kit/page-editor/core';
import type { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { photoNode } from './story.ts';
import { splitSide } from '#lib/page/split.ts';
import { patchBlock } from '#lib/page/blocks.ts';

// Read the live section after the file picker closes. Remove only the previous
// image and its tasks. The core owns successful URLs (including undo history).
export function attachPhoto(
	ed: EditorState,
	target: { page: string; id: string; kind: string },
	file: File
) {
	if (ed.open !== target.page) return;
	const current = ed.find(target.id)?.node;
	if (!current || current.preset !== target.kind) return;
	if (current.children?.some((child) => splitSide(child.style) === 'media')) return;
	if (
		!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(file.type) ||
		!file.size ||
		file.size > 10_000_000
	) {
		ed.say('Choose a PNG, JPEG, GIF, WebP or SVG up to 10 MB.');
		return;
	}
	const previous = current.children?.find(photoNode);
	if (previous) return ed.addImageFile(file, previous);
	const url = URL.createObjectURL(file);
	const call = pasteFile(ed.doc, file, url, { page: ed.open, id: `photo-${crypto.randomUUID()}` });
	if (!call || call.name !== 'insertNode') {
		URL.revokeObjectURL(url);
		ed.say('Choose an image file.');
		return;
	}
	const kept = current.children ?? [];
	const tasks = tasksOf(ed.doc, ed.page, everyId(kept));
	if (
		!ed.replaceBlock(
			{ ...patchBlock(current, { phoneFrame: undefined }), children: [...kept, call.args.node] },
			[...tasks, ...(call.args.tasks ?? [])]
		)
	)
		URL.revokeObjectURL(url);
}
