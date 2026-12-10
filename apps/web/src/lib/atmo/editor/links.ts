/**
 * A links section (`preset: links`): one vertical flow of links, plus at most one nested
 * horizontal flow of social icons. Each link is a `content#link` leaf whose look is its
 * presentation: `#button`, `#icon`, or none (a card with title and description). Every edit
 * writes the node directly; children the editor does not know are moved and removed only, and
 * otherwise kept as stored. Pure.
 */
import { toUri, truncate } from '@atmo-dev/kit/page';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import { everyId, move } from './stack.ts';

type Data = Record<string, unknown>;

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined);

export const LOOKS = [
	{ value: 'button', label: 'Button' },
	{ value: 'card', label: 'Card' },
	{ value: 'icon', label: 'Icon' }
] as const;
export type Look = (typeof LOOKS)[number]['value'];

const PRESENTATION = 'page.atmo.presentation#';

/** A link this editor edits: a leaf with `content#link`, shown as a button, card or icon. */
export function isLink(node: AnyNode): boolean {
	const presentation = obj(node.presentation).$type;
	return (
		node.kind !== 'container' &&
		!Array.isArray(node.children) &&
		!node.generatedChildren &&
		obj(node.content).$type === 'page.atmo.content#link' &&
		typeof obj(node.content).uri === 'string' &&
		(presentation === undefined ||
			presentation === `${PRESENTATION}button` ||
			presentation === `${PRESENTATION}icon`)
	);
}

export function lookOf(node: AnyNode): Look {
	const presentation = obj(node.presentation).$type;
	if (presentation === `${PRESENTATION}button`) return 'button';
	if (presentation === `${PRESENTATION}icon`) return 'icon';
	return 'card';
}

/** The nested row of icons: a horizontal flow among the column's children. */
export function isIconRow(node: AnyNode): boolean {
	const layout = obj(node.layout);
	return (
		Array.isArray(node.children) &&
		!node.content &&
		!node.generatedChildren &&
		layout.$type === 'page.atmo.layout#flow' &&
		layout.direction === 'horizontal'
	);
}

export const iconRowOf = (column: AnyNode): AnyNode | undefined =>
	(column.children ?? []).find(isIconRow);

export interface LinkFields {
	uri: string;
	title?: string;
	description?: string;
}

export function linkFields(node: AnyNode): LinkFields {
	const content = obj(node.content);
	return {
		uri: String(content.uri ?? ''),
		title: str(content.title),
		description: str(content.description)
	};
}

/** A link the format allows (`https:`, `http:`, `mailto:`, `tel:`), or undefined. */
export const linkUri = (value: string): string | undefined => toUri(value);

/** Whether the URI can be edited here: a contact card (`data:text/vcard`) keeps its own. */
export const editableUri = (uri: string) => !/^data:/i.test(uri);

/** A new id for a node in this column's page. */
function freshId(column: AnyNode, taken: Set<string>, base: string): string {
	everyId([column], taken);
	if (!taken.has(base)) return base;
	for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

function slug(text: string): string {
	const value = text
		.toLowerCase()
		.replace(/^[a-z]+:(\/\/)?(www\.)?/, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 24)
		.replace(/-+$/, '');
	return value || 'link';
}

export interface LinkContext {
	/** Ids already used on the page (the column's own are added). */
	taken: Set<string>;
	/** The icon for a URL, if it is a profile on a known platform. */
	detectPlatform: (uri: string) => string | null;
}

/** Sets a link's look. An icon gets its platform from the URL; other looks drop it. */
export function setLook(node: AnyNode, look: Look, detect: LinkContext['detectPlatform']): void {
	if (look === 'card') {
		delete node.presentation;
	} else if (look === 'button') {
		node.presentation = { $type: `${PRESENTATION}button` };
	} else if (lookOf(node) !== 'icon') {
		const platform = detect(linkFields(node).uri);
		node.presentation = { $type: `${PRESENTATION}icon`, ...(platform ? { platform } : {}) };
	}
}

/** Writes changed fields. Returns why the URI was refused, if it was. */
export function setFields(
	node: AnyNode,
	fields: Partial<LinkFields>,
	detect: LinkContext['detectPlatform']
): string | undefined {
	const content = { ...obj(node.content) };
	if (fields.uri !== undefined && fields.uri !== content.uri) {
		const uri = linkUri(fields.uri);
		if (!uri) return 'Enter a web address, an email (mailto:) or a phone number (tel:).';
		content.uri = uri;
		if (lookOf(node) === 'icon') {
			const platform = detect(uri);
			const presentation = { ...obj(node.presentation) };
			if (platform) presentation.platform = platform;
			else delete presentation.platform;
			node.presentation = presentation;
		}
	}
	for (const key of ['title', 'description'] as const) {
		const value = fields[key];
		if (value === undefined) continue;
		const text = truncate(value.trim() ? value : undefined, key === 'title' ? 300 : 3000);
		if (text === undefined) delete content[key];
		else content[key] = text;
	}
	node.content = content;
}

/** A new link node; undefined when the URI is not one the format allows. */
export function newLink(
	column: AnyNode,
	raw: string,
	look: Look,
	ctx: LinkContext,
	title?: string
): AnyNode | undefined {
	const uri = linkUri(raw);
	if (!uri) return undefined;
	const platform = ctx.detectPlatform(uri);
	const node: AnyNode = {
		id: freshId(column, ctx.taken, platform ?? slug(uri)),
		kind: 'leaf',
		content: { $type: 'page.atmo.content#link', uri, ...(title ? { title } : {}) }
	};
	if (look === 'button') node.presentation = { $type: `${PRESENTATION}button` };
	if (look === 'icon') {
		node.presentation = { $type: `${PRESENTATION}icon`, ...(platform ? { platform } : {}) };
	}
	return node;
}

/** The look a pasted link gets: an icon for a profile on a known platform, else a button. */
export const lookFor = (uri: string, detect: LinkContext['detectPlatform']): Look =>
	detect(uri) ? 'icon' : 'button';

/** The column's row of icons; made (at the end of the column) when there is none. */
export function ensureIconRow(column: AnyNode, taken: Set<string>): AnyNode {
	const existing = iconRowOf(column);
	if (existing) return existing;
	const row: AnyNode = {
		id: freshId(column, taken, 'socials'),
		kind: 'container',
		layout: {
			$type: 'page.atmo.layout#flow',
			direction: 'horizontal',
			wrap: true,
			align: 'center'
		},
		children: []
	};
	column.children = [...(column.children ?? []), row];
	return row;
}

/** Adds a link: icons go into the row of icons, everything else to the end of the column. */
export function addLink(column: AnyNode, node: AnyNode, taken: Set<string>): void {
	if (lookOf(node) === 'icon') {
		const row = ensureIconRow(column, taken);
		row.children = [...(row.children ?? []), node];
		return;
	}
	const children = [...(column.children ?? [])];
	// Before the row of icons, when it is the last thing in the column.
	const row = children.findIndex(isIconRow);
	const at = row >= 0 && row === children.length - 1 ? row : children.length;
	children.splice(at, 0, node);
	column.children = children;
}

/** The list a node is in: the column itself, or its row of icons. */
function parentOf(column: AnyNode, id: string): AnyNode | undefined {
	if ((column.children ?? []).some((node) => node.id === id)) return column;
	const row = iconRowOf(column);
	return row && (row.children ?? []).some((node) => node.id === id) ? row : undefined;
}

export function findLink(column: AnyNode, id: string): AnyNode | undefined {
	return parentOf(column, id)?.children?.find((node) => node.id === id);
}

export function removeLink(column: AnyNode, id: string): void {
	const parent = parentOf(column, id);
	if (!parent) return;
	parent.children = (parent.children ?? []).filter((node) => node.id !== id);
	// An empty row of icons goes with its last icon.
	const row = iconRowOf(column);
	if (row && parent === row && !row.children?.length) {
		column.children = (column.children ?? []).filter((node) => node !== row);
	}
}

/** Moves a node within its list (the column or the row of icons). */
export function moveLink(column: AnyNode, id: string, to: { by: number } | { index: number }) {
	const parent = parentOf(column, id);
	if (!parent) return false;
	const list = [...(parent.children ?? [])];
	const from = list.findIndex((node) => node.id === id);
	if (!move(list, from, 'by' in to ? from + to.by : to.index)) return false;
	parent.children = list;
	return true;
}

/**
 * Changes a link's look. A link that becomes an icon moves into the row of icons; an icon that
 * becomes a button or card moves out of it, to the end of the column.
 */
export function changeLook(column: AnyNode, id: string, look: Look, ctx: LinkContext): void {
	const node = findLink(column, id);
	if (!node || lookOf(node) === look) return;
	const inRow = parentOf(column, id) !== column;
	setLook(node, look, ctx.detectPlatform);
	if ((look === 'icon') === inRow) return;
	const parent = parentOf(column, id)!;
	parent.children = (parent.children ?? []).filter((entry) => entry !== node);
	const row = iconRowOf(column);
	if (row && !row.children?.length) {
		column.children = (column.children ?? []).filter((entry) => entry !== row);
	}
	addLink(column, node, ctx.taken);
}

/** A links column for a Links page that has none yet: after the profile. */
export function newLinksColumn(id: string): AnyNode {
	return {
		id,
		kind: 'container',
		preset: 'links',
		layout: { $type: 'page.atmo.layout#flow' },
		style: { width: 'narrow' },
		children: []
	};
}

/** A short title for a link from its address, until a better one is known. */
export function titleFor(uri: string): string {
	try {
		const url = new URL(uri);
		if (url.protocol === 'mailto:') return url.pathname;
		if (url.protocol === 'tel:') return url.pathname;
		return url.hostname.replace(/^www\./, '') + (url.pathname === '/' ? '' : url.pathname);
	} catch {
		return uri;
	}
}
