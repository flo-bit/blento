/**
 * Section editors: how the editor edits each kind of top-level node (`stack.ts`, `sectionKind`).
 * A Bento grid is edited card by card (`document.svelte.ts`) and the profile by the site settings;
 * every other kind with an editor here is drawn by its `component`, which writes into the node
 * directly and calls `onchange`. A section without an editor is shown as published and kept as
 * stored.
 */
import type { Component } from 'svelte';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import type { Leaf, ViewNode } from '#lib/page/types.ts';
import LinksSection from './section/LinksSection.svelte';
import ListSection from './section/ListSection.svelte';
import TextSection from './section/TextSection.svelte';
import { sectionKind, type SectionKind } from './stack.ts';
import type { EditorDoc, PageDoc } from './tree.ts';

export interface SectionEditorProps {
	/** The top-level node it edits, in the page record. */
	node: AnyNode;
	doc: EditorDoc;
	page: PageDoc;
	/** After every change to the node. */
	onchange: () => void;
	/** How the published page drew this node when the editor opened, if it did. */
	view?: ViewNode;
	/** How the published page drew a node inside it (a link the editor does not know). */
	leafOf: (id: string) => Leaf | undefined;
	/** Selected: it gets new links and pasted ones. */
	onactivate: () => void;
}

export interface SectionEditor {
	kind: SectionKind;
	component: Component<SectionEditorProps>;
}

export const sectionEditors: SectionEditor[] = [
	{ kind: 'text', component: TextSection },
	{ kind: 'links', component: LinksSection },
	{ kind: 'list', component: ListSection }
];

export const editorFor = (node: AnyNode): SectionEditor | undefined => {
	const kind = sectionKind(node);
	return sectionEditors.find((editor) => editor.kind === kind);
};
