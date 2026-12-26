import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Editor } from '@tiptap/core';
import Document from '@tiptap/extension-document';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { EditorState, type Transaction } from '@tiptap/pm/state';
import type { DecorationSet } from '@tiptap/pm/view';

const loading = vi.fn();
let online = true;

function mockLanguages() {
	vi.doMock('./languages', async (original) => {
		loading();
		if (!online) throw new Error('offline');
		return original();
	});
}

/** The parts of an editor the extension uses; unit tests have no DOM. */
async function edit(content: object[]) {
	const { highlightedCodeBlock } = await import('./code-block');
	const editor = new Editor({
		element: null,
		extensions: [Document, Paragraph, Text, highlightedCodeBlock()],
		content: { type: 'doc', content }
	});
	const sent: Transaction[] = [];
	const view = {
		composing: false,
		dom: new EventTarget(),
		state: EditorState.create({ doc: editor.state.doc, plugins: editor.extensionManager.plugins }),
		dispatch(tr: Transaction) {
			sent.push(tr);
			view.state = view.state.apply(tr);
		}
	};
	Object.defineProperties(editor, { view: { value: view }, isDestroyed: { value: false } });
	return {
		view,
		sent,
		destroy: () => editor.emit('destroy'),
		colors: () =>
			view.state.plugins
				.flatMap(
					(plugin) =>
						(
							plugin.props.decorations?.call(plugin, view.state) as DecorationSet | undefined
						)?.find() ?? []
				)
				.map((d) => [
					view.state.doc.textBetween(d.from, d.to),
					(d as unknown as { type: { attrs: { class: string } } }).type.attrs.class
				])
	};
}

const paragraph = { type: 'paragraph', content: [{ type: 'text', text: 'const a' }] };
const code = (text: string, language: string | null = null) => ({
	type: 'codeBlock',
	attrs: { language },
	content: [{ type: 'text', text }]
});

beforeEach(() => {
	vi.resetModules();
	vi.clearAllMocks();
	online = true;
	vi.stubGlobal('window', new EventTarget());
	mockLanguages();
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

test('loads the languages with the first code block only', async () => {
	const editor = await edit([paragraph]);
	editor.view.dispatch(editor.view.state.tr.insertText('b', 1));
	await new Promise((done) => setTimeout(done, 20));
	expect(loading).not.toHaveBeenCalled();

	const block = editor.view.state.schema.nodeFromJSON(code('const a = 1;'));
	editor.view.dispatch(editor.view.state.tr.insert(0, block));
	expect(editor.colors()).toEqual([]);
	await vi.waitFor(() => expect(editor.colors()).toContainEqual(['const', 'hljs-keyword']));
	expect(loading).toHaveBeenCalledOnce();
});

test('coloring a draft is not an edit', async () => {
	const editor = await edit([code('const a = 1;')]);
	const doc = editor.view.state.doc;
	await vi.waitFor(() => expect(editor.colors()).toContainEqual(['const', 'hljs-keyword']));
	expect(editor.sent).toHaveLength(1);
	expect(editor.sent[0].docChanged).toBe(false);
	expect(editor.sent[0].getMeta('addToHistory')).toBe(false);
	expect(editor.sent[0].getMeta('preventUpdate')).toBe(true);
	expect(editor.view.state.doc).toBe(doc);

	editor.view.dispatch(editor.view.state.tr.insertText('let b; ', 1));
	expect(editor.colors()).toContainEqual(['let', 'hljs-keyword']);
});

test('knows rare languages, and guesses for unknown ones', async () => {
	const editor = await edit([code('Если А Тогда', '1c'), code('#include <a.h>', 'nope')]);
	await vi.waitFor(() => expect(editor.colors()).toContainEqual(['Если', 'hljs-keyword']));
	expect(editor.colors()).toContainEqual(['include', 'hljs-meta hljs-keyword']);
});

test('waits for an input method to finish', async () => {
	const editor = await edit([code('const a = 1;')]);
	editor.view.composing = true;
	await vi.waitFor(() => expect(loading).toHaveBeenCalled());
	await new Promise((done) => setTimeout(done, 200));
	expect(editor.sent).toEqual([]);
	editor.view.composing = false;
	editor.view.dom.dispatchEvent(new Event('compositionend'));
	await vi.waitFor(() => expect(editor.colors()).toContainEqual(['const', 'hljs-keyword']));
});

test('offline, code stays plain and colors when the connection returns', async () => {
	online = false;
	const gone = await edit([code('const a = 1;')]);
	const editor = await edit([code('const a = 1;')]);
	await new Promise((done) => setTimeout(done, 50));
	const tries = loading.mock.calls.length;
	// Typing does not retry each time.
	editor.view.dispatch(editor.view.state.tr.insertText('x', 1).delete(1, 2));
	await new Promise((done) => setTimeout(done, 20));
	expect(loading).toHaveBeenCalledTimes(tries);
	expect(editor.colors()).toEqual([]);

	gone.destroy();
	online = true;
	vi.resetModules();
	mockLanguages();
	window.dispatchEvent(new Event('online'));
	await vi.waitFor(() => expect(editor.colors()).toContainEqual(['const', 'hljs-keyword']));
	expect(gone.sent).toEqual([]);
});
