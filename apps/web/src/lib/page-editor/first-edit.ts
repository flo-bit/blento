import { count } from '../product.ts';
import type { EditorState } from './editor.svelte.ts';

/** Subscribe after initial draft replay. Selection, save snapshots and loading
 * another starter are not edits, even if the draft already has undo history. */
export function watchFirstEdit(ed: EditorState, importing: () => boolean) {
	let previous = ed.core.get();
	const stop = ed.core.subscribe((next) => {
		const before = previous;
		previous = next;
		if (
			next.doc === before.doc ||
			!next.dirty ||
			!next.canUndo ||
			next.saving ||
			before.saving ||
			ed.reapplying ||
			importing()
		)
			return;
		stop();
		count('first_edit');
	});
	return stop;
}
