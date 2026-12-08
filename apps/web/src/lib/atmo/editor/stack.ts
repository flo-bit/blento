/**
 * A page as a stack of sections (docs/phase-2.md, "The editor's four modes"): what kind each
 * top-level node is, and the edits on the stack itself: add, remove, move, width, and the page's
 * kind (`page.preset`). Every edit writes the page record directly and touches nothing else, so a
 * section the editor does not know goes back to the repository as it came. Pure.
 */
import type { AnyNode } from '../item.ts';
import { BENTO_COLUMNS, ensureGrid, isBentoGrid, sectionsOf } from './tree.ts';

type Data = Record<string, unknown>;

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const typeOf = (value: unknown) => obj(value).$type;

/** The page kinds the editor offers; `page.preset`. */
export const PAGE_KINDS = [
	{ value: 'bento', label: 'Bento', description: 'Cards on a grid.' },
	{ value: 'links', label: 'Links', description: 'One column of links.' },
	{ value: 'sections', label: 'Sections', description: 'Text, links, cards and lists, stacked.' }
] as const;
export type PageKind = (typeof PAGE_KINDS)[number]['value'];

/** The page's kind; an unknown or absent preset is edited as Bento, and kept as stored. */
export function pageKind(page: Data): PageKind {
	const preset = page.preset;
	return preset === 'links' || preset === 'sections' ? preset : 'bento';
}

/** Switching a page's kind only changes `preset`; the sections stay as they are. */
export function setPageKind(page: Data, kind: PageKind): void {
	page.preset = kind;
}

/**
 * What opening a page in the editor writes: a Bento or Sections page with nothing but a profile
 * gets a grid for its first cards. Any other page is opened as stored; a grid or a column of links
 * it needs is added with its first card or link, so a page opened and saved without edits stays
 * the same record.
 */
export function prepare(page: Data): void {
	const others = sectionsOf(page).filter((node) => sectionKind(node) !== 'profile');
	if (others.length === 0 && pageKind(page) !== 'links') ensureGrid(page);
}

/**
 * What a top-level node is to the editor:
 * - `profile`: the site's identity;
 * - `grid`: a Bento grid (8/8 columns, square rows, every child placed), edited card by card;
 * - `links`: a vertical flow of links (a links column);
 * - `text`: one text leaf;
 * - `list`: records or posts from a source;
 * - `other`: anything else, shown as published and kept as stored.
 */
export type SectionKind = 'profile' | 'grid' | 'links' | 'text' | 'list' | 'other';

export function sectionKind(node: AnyNode): SectionKind {
	const content = obj(node.content);
	if (content.$type === 'page.atmo.content#profile') return 'profile';
	if (node.generatedChildren) return isList(node) ? 'list' : 'other';
	if (isBentoGrid(node) && node.kind !== 'leaf') return 'grid';
	if (isLinksFlow(node)) return 'links';
	if (
		node.kind !== 'container' &&
		!Array.isArray(node.children) &&
		content.$type === 'page.atmo.content#text' &&
		!node.presentation &&
		typeof content.text === 'string'
	) {
		return 'text';
	}
	return 'other';
}

/** A list section: one input of a known source type, one binding of a known type. */
function isList(node: AnyNode): boolean {
	const generated = obj(node.generatedChildren);
	const inputs = Array.isArray(node.inputs) ? (node.inputs as Data[]) : [];
	const input = inputs.find((entry) => entry.name === generated.input);
	const source = typeOf(input?.source);
	return (
		!node.content &&
		!Array.isArray(node.children) &&
		(source === 'page.atmo.source#repoRecords' || source === 'page.atmo.source#query') &&
		/^page\.atmo\.binding#(records|documents|items)$/.test(String(typeOf(generated.binding)))
	);
}

/** A vertical flow without content of its own: a column of links (and other leaves). */
export function isLinksFlow(node: AnyNode): boolean {
	const layout = obj(node.layout);
	return (
		node.kind === 'container' &&
		Array.isArray(node.children) &&
		!node.content &&
		!node.generatedChildren &&
		layout.$type === 'page.atmo.layout#flow' &&
		(layout.direction ?? 'vertical') === 'vertical'
	);
}

// ---------------------------------------------------------------------------------------------
// Ids

/** Every node id of the page. */
export function everyId(nodes: AnyNode[], out = new Set<string>()): Set<string> {
	for (const node of nodes) {
		out.add(node.id);
		if (Array.isArray(node.children)) everyId(node.children, out);
	}
	return out;
}

/** `base`, or `base-2`, `base-3`, … : the first one the page does not use yet. */
export function freeId(page: Data, base: string): string {
	const taken = everyId(sectionsOf(page));
	if (!taken.has(base)) return base;
	for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

// ---------------------------------------------------------------------------------------------
// New sections

export const NEW_SECTIONS = ['text', 'links', 'grid', 'list'] as const;
export type NewSection = (typeof NEW_SECTIONS)[number];

export function newSection(page: Data, kind: NewSection): AnyNode {
	switch (kind) {
		case 'text':
			return {
				id: freeId(page, 'text'),
				kind: 'leaf',
				preset: 'text',
				content: { $type: 'page.atmo.content#text', text: '', format: 'markdown' }
			};
		case 'links':
			return {
				id: freeId(page, 'links'),
				kind: 'container',
				preset: 'links',
				layout: { $type: 'page.atmo.layout#flow' },
				style: { width: 'narrow' },
				children: []
			};
		case 'grid':
			return {
				id: freeId(page, 'grid'),
				kind: 'container',
				preset: 'grid',
				layout: {
					$type: 'page.atmo.layout#grid',
					default: { columns: BENTO_COLUMNS },
					wide: { columns: BENTO_COLUMNS },
					rows: 'square'
				},
				children: []
			};
		case 'list':
			// Its source is written right after (`lists.ts`, `setSource`).
			return {
				id: freeId(page, 'list'),
				kind: 'container',
				preset: 'list',
				layout: { $type: 'page.atmo.layout#flow' },
				style: { width: 'narrow' }
			};
	}
}

// ---------------------------------------------------------------------------------------------
// The stack

/** Moves an entry of a list to another index, in place. */
export function move<T>(list: T[], from: number, to: number): boolean {
	if (from === to || from < 0 || from >= list.length) return false;
	const target = Math.min(Math.max(to, 0), list.length - 1);
	if (target === from) return false;
	const [entry] = list.splice(from, 1);
	list.splice(target, 0, entry);
	return true;
}

export function addSection(page: Data, node: AnyNode, index?: number): void {
	const sections = [...sectionsOf(page)];
	sections.splice(index ?? sections.length, 0, node);
	page.sections = sections;
}

export function removeSection(page: Data, id: string): AnyNode | undefined {
	const sections = sectionsOf(page);
	const node = sections.find((entry) => entry.id === id);
	if (node) page.sections = sections.filter((entry) => entry !== node);
	return node;
}

/** Moves the section `id` by `by` places (−1 up, 1 down) or to an index. */
export function moveSection(page: Data, id: string, to: { by: number } | { index: number }) {
	const sections = [...sectionsOf(page)];
	const from = sections.findIndex((entry) => entry.id === id);
	if (from < 0) return false;
	const index = 'by' in to ? from + to.by : to.index;
	if (!move(sections, from, index)) return false;
	page.sections = sections;
	return true;
}

export type Width = 'narrow' | 'normal' | 'full';

export function widthOf(node: AnyNode): Width {
	const width = obj(node.style).width;
	return width === 'narrow' || width === 'full' ? width : 'normal';
}

/** `normal` is the default and is stored as no width at all. */
export function setWidth(node: AnyNode, width: Width): void {
	const style = { ...obj(node.style) };
	if (width === 'normal') delete style.width;
	else style.width = width;
	if (Object.keys(style).length) node.style = style;
	else delete node.style;
}

/** A section's heading (`label`); empty removes it. */
export function setLabel(node: AnyNode, label: string): void {
	const text = Array.from(label).slice(0, 300).join('');
	if (text.trim()) node.label = text;
	else delete node.label;
}
