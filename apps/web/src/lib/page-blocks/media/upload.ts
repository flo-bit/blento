import { pasteFile, tasksOf, everyId } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import type { EditorState } from '#lib/page-editor/editor.svelte.ts';

export const accepts = 'image/png,image/jpeg,image/gif,image/webp,image/svg+xml';
export function validImage(file: File) {
	return accepts.split(',').includes(file.type) && file.size > 0 && file.size <= 10 * 1024 * 1024;
}

// A batch is one undo step. Keep pending tasks belonging to previous drops and
// leave the successful object URLs alive for Kit history and draft persistence.
export function upload(ed: EditorState, section: PageNode, files: File[]) {
	const current = ed.find(section.id)?.node;
	if (!current || current.preset !== section.preset) return;
	const tasks = tasksOf(ed.doc, ed.page, everyId([current]));
	const children = [...(current.children ?? [])];
	const urls: string[] = [];
	const start = children.length;
	for (const file of files) {
		if (!validImage(file)) continue;
		const url = URL.createObjectURL(file);
		const call = pasteFile(ed.doc, file, url, {
			page: ed.open,
			id: `photo-${crypto.randomUUID()}`
		});
		if (call?.name !== 'insertNode') {
			URL.revokeObjectURL(url);
			continue;
		}
		urls.push(url);
		children.push(call.args.node);
		tasks.push(...(call.args.tasks ?? []));
	}
	if (urls.length) {
		if (!ed.replaceBlock({ ...current, children }, tasks)) {
			for (const url of urls) URL.revokeObjectURL(url);
			return;
		}
		ed.select(children[start].id);
	}
	if (urls.length !== files.length)
		ed.say('Choose PNG, JPEG, GIF, WebP or SVG images up to 10 MB each.');
}
