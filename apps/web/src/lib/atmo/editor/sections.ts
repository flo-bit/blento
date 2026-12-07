/**
 * Section editors: where editors for sections other than the Bento grid plug in (links pages,
 * text sections, carousels). The Bento editor walks the page's top-level nodes in order: a Bento
 * grid is edited card by card (`document.svelte.ts`), a node one of these editors `edits` is
 * drawn by its `component`, which writes into the node directly, and every other section is
 * shown as published and kept as stored.
 *
 * None are registered yet.
 */
import type { Component } from 'svelte';
import type { AnyNode } from '../item.ts';
import type { EditorDoc, PageDoc } from './tree.ts';

export interface SectionEditorProps {
	/** The id of the top-level node it edits. */
	node: string;
	doc: EditorDoc;
	page: PageDoc;
	isMobile: boolean;
}

export interface SectionEditor {
	/** True for a node this editor edits. */
	edits: (node: AnyNode) => boolean;
	component: Component<SectionEditorProps>;
}

export const sectionEditors: SectionEditor[] = [];
