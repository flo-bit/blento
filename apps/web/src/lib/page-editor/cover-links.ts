import { pageUri } from '@atmo-dev/kit/page-editor/core';
import { blockOptions } from '#lib/page/blocks.ts';
import { setCoverLinks } from '#lib/page-blocks/story/cover-links.ts';
import type { EditorState } from './editor.svelte.ts';

/** A cover points at the record, not its editable address or position in the menu. */
export function projectTarget(ed: EditorState, id: string) {
	const parent = ed.find(id)?.parent;
	if (!parent) return;
	const uri = blockOptions(parent).projectPage;
	if (typeof uri !== 'string') return;
	const target = ed.pages.find(({ rkey }) => pageUri(ed.doc, rkey) === uri);
	if (!target) return;
	const title = ed.menu.find((item) => item.uri === uri)?.label ?? ed.pageTitle(target);
	return { rkey: target.rkey, title };
}

export function editorCoverLinks(ed: EditorState) {
	setCoverLinks((id) => {
		if (!ed.preview) return;
		const target = projectTarget(ed, id);
		if (target)
			return {
				...target,
				href: `?page=${encodeURIComponent(target.rkey)}`,
				open: () => {
					ed.openPage(target.rkey);
					window.scrollTo({ top: 0, behavior: 'instant' });
				}
			};
	});
}
