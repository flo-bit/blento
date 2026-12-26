import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import type { Editor } from '@tiptap/core';
import { createLowlight } from 'lowlight';

const REFRESH = 'code-highlight-refresh';
const RETRY_MS = 30_000;
const plain = { type: 'root', children: [] };

/**
 * Code blocks highlighted with every highlight.js language, which load when the first block
 * appears. Until then, and while they cannot load, code is plain and edits as usual. A failed
 * load is tried again when the connection returns, or by a later edit.
 */
export function highlightedCodeBlock() {
	let lowlight: ReturnType<typeof createLowlight> | undefined;
	let editor: Editor | undefined;
	let loading = false;
	let retryAt = 0;

	const refresh = () => {
		if (!editor || editor.isDestroyed) return;
		const { view } = editor;
		// Redrawing the text an input method is composing would interrupt it.
		if (view.composing) {
			view.dom.addEventListener('compositionend', () => setTimeout(refresh), { once: true });
			return;
		}
		// Not an edit: no undo step and no update event, even if the editor adds its empty last line.
		view.dispatch(
			view.state.tr
				.setMeta(REFRESH, true)
				.setMeta('addToHistory', false)
				.setMeta('preventUpdate', true)
		);
	};

	const load = async () => {
		if (loading || Date.now() < retryAt) return;
		loading = true;
		const loaded = await import('./languages').catch(() => undefined);
		loading = false;
		if (!editor) return;
		if (loaded) {
			window.removeEventListener('online', retry);
			lowlight = createLowlight(loaded.all);
			refresh();
		} else {
			retryAt = Date.now() + RETRY_MS;
			window.addEventListener('online', retry);
		}
	};
	const retry = () => {
		retryAt = 0;
		void load();
	};
	const pending = () => {
		void load();
		return plain;
	};

	return CodeBlockLowlight.extend({
		addProseMirrorPlugins() {
			editor = this.editor;
			const plugins = this.parent?.() ?? [];
			// The highlighting plugin, last, only looks at code again when the document changes.
			const state = plugins.at(-1)?.spec.state;
			if (state) {
				const { init, apply } = state;
				state.apply = function (tr, value, before, after) {
					return tr.getMeta(REFRESH)
						? init.call(this, {}, after)
						: apply.call(this, tr, value, before, after);
				};
			}
			return plugins;
		},
		onDestroy() {
			editor = undefined;
			window.removeEventListener('online', retry);
		}
	}).configure({
		defaultLanguage: 'js',
		lowlight: {
			highlight: (language: string, code: string) =>
				lowlight ? lowlight.highlight(language, code) : pending(),
			highlightAuto: (code: string) => (lowlight ? lowlight.highlightAuto(code) : pending()),
			listLanguages: () => lowlight?.listLanguages() ?? [],
			registered: (language: string) => lowlight?.registered(language) ?? false
		}
	});
}
