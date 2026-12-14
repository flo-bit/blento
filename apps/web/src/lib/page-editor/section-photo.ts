import { everyId, pasteFile, tasksOf } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { SECTION_PHOTO, photoLook, type PhotoLook } from '../page/section-photo.ts';
import { splitPanel } from '../page/split.ts';
import { patchBlock } from '../page/blocks.ts';
import { validImage } from '../page-blocks/media/upload.ts';
import type { EditorState } from './editor.svelte.ts';

export const photoFor = (ed: EditorState, id: string) =>
	ed.sections.find((n) => photoLook(n)?.target === id);
export function stylePhoto(node: PageNode, patch: Partial<PhotoLook>): PageNode {
	const old = (node.style as { sectionPhoto?: PhotoLook } | undefined)?.sectionPhoto;
	return { ...node, style: { ...node.style, sectionPhoto: { ...old, ...patch } } } as PageNode;
}
export function uploadPaper(ed: EditorState, section: PageNode, file: File) {
	if (!ed.content.includes(section)) return;
	if (!validImage(file)) return ed.say('Choose a PNG, JPEG, GIF, WebP or SVG up to 10 MB.');
	const prior = photoFor(ed, section.id);
	const id = prior?.id ?? `paper-${crypto.randomUUID()}`;
	const url = URL.createObjectURL(file);
	const call = pasteFile(ed.doc, file, url, { page: ed.open, id });
	if (call?.name !== 'insertNode') {
		URL.revokeObjectURL(url);
		return ed.say('Could not add that image.');
	}
	const style = { ...prior?.style };
	delete (style as Record<string, unknown>).imageFrame;
	const node = stylePhoto(
		{ ...prior, ...call.args.node, preset: SECTION_PHOTO, style },
		{ target: section.id }
	);
	const tx = ed.core.transaction({});
	const result = tx.run(prior ? 'replaceNode' : 'insertNode', { ...call.args, node });
	const final =
		'error' in result || !splitPanel(section)
			? result
			: tx.run('replaceNode', {
					page: ed.open,
					node: patchBlock(section, { tone: undefined }),
					tasks: tasksOf(ed.doc, ed.page, everyId([section]))
				});
	if ('error' in final) {
		tx.cancel();
		URL.revokeObjectURL(url);
		return ed.say(final.error.message);
	}
	tx.commit();
	return id;
}
export function adjustPaper(
	ed: EditorState,
	node: PageNode,
	patch: Partial<Pick<PhotoLook, 'ink' | 'shade'>>
) {
	if (!photoLook(node) || ed.find(node.id)?.node !== node) return;
	const tx = ed.core.transaction('shade' in patch ? { key: `shade:${ed.open}:${node.id}` } : {});
	const result = tx.run('replaceNode', {
		page: ed.open,
		node: stylePhoto(node, patch),
		tasks: tasksOf(ed.doc, ed.page, everyId([node]))
	});
	if ('error' in result) {
		tx.cancel();
		return ed.say(result.error.message);
	}
	tx.commit();
}
