import { isConnected } from '#lib/page-editor/integrations.ts';
import { changed } from '#lib/page-editor/placement.ts';
import { kindOf } from '#lib/page-editor/document.ts';
import { elementOf, fits } from '#lib/page-editor/registry.ts';
import { blankSection, pasteFile, tasksOf, everyId } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import type { EditorState } from '#lib/page-editor/editor.svelte.ts';

export const accepts = 'image/png,image/jpeg,image/gif,image/webp,image/svg+xml';
export function validImage(file: File) {
	return accepts.split(',').includes(file.type) && file.size > 0 && file.size <= 10 * 1024 * 1024;
}

// A batch is one undo step. Keep pending tasks belonging to previous drops and
// leave the successful object URLs alive for Kit history and draft persistence.
export function upload(ed: EditorState, section: PageNode | undefined, files: File[]) {
	if (!ed.validAdd || (section && (ed.find(section.id)?.node !== section || isConnected(section))))
		return ed.say(changed);
	if (section && !fits(kindOf(section), elementOf('image'))) {
		if (!ed.insertion?.implicit) return ed.say(changed);
		section = undefined;
	}
	if (section && ['grid', 'canvas'].includes(kindOf(section))) {
		// Use ordinary card placement for grids and Canvas hosts. Each photo sees
		// the previous placement, but a failed batch or Undo leaves no cards behind.
		if (!files.length || !files.every(validImage))
			return ed.say('Choose PNG, JPEG, GIF, WebP or SVG images up to 10 MB each.');
		const tx = ed.core.transaction();
		const urls: string[] = [];
		const { currentId, selected, insertion, slot } = ed;
		let committed = false;
		try {
			for (const file of files) {
				const url = URL.createObjectURL(file);
				urls.push(url);
				const result = ed.addNode(elementOf('image')!.type, {}, { file, url }, tx);
				if ('error' in result) return ed.say(result.error);
				ed.beginAdd('local', ed.find(section.id)!.node);
			}
			tx.commit();
			committed = true;
		} finally {
			if (!committed) {
				tx.cancel();
				for (const url of urls) URL.revokeObjectURL(url);
				ed.select(selected);
				ed.currentId = currentId;
				ed.insertion = insertion;
				ed.slot = slot;
			}
		}
		return;
	}
	const current = section ?? {
		...blankSection('links', ed.core.freeId(ed.open)),
		preset: 'gallery'
	};
	if (!section) delete current.style;
	const tasks = tasksOf(ed.doc, ed.page, everyId([current]));
	const children = [...(current.children ?? [])];
	const urls: string[] = [];
	const start = ed.insertion?.drop?.index ?? children.length;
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
		children.splice(start + urls.length, 0, call.args.node);
		urls.push(url);
		tasks.push(...(call.args.tasks ?? []));
	}
	if (urls.length) {
		const node = { ...current, children };
		const ok = section
			? ed.replaceBlock(node, tasks)
			: !(
					'error' in
					ed.core.run('insertNode', { page: ed.open, index: ed.insertionIndex, node, tasks })
				);
		if (!ok) {
			for (const url of urls) URL.revokeObjectURL(url);
			return;
		}
		ed.select(children[start].id);
	}
	if (urls.length !== files.length)
		ed.say('Choose PNG, JPEG, GIF, WebP or SVG images up to 10 MB each.');
}
