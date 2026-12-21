/**
 * The v3 editor's reading of the document: section kinds, names, the profile, and the one change
 * it makes when a site opens (stored section labels become Heading elements). Pure, on the kit's
 * `PageDocument`; every change goes through the core's commands.
 */
import {
	applyCalls,
	blankSection,
	createPageEditor,
	markStored,
	type CorePageEditor,
	type PageEditorOptions,
	childrenOf,
	coreCardType,
	isEditableGrid,
	matchCoreCard,
	newCardNode,
	sectionKind,
	type CommandCall,
	type PageDocument,
	type StoredPage
} from '@atmo-dev/kit/page-editor/core';
import type { PageHost, PageNode } from '@atmo-dev/kit/page';

import { recoverDrawings } from './drawing-recovery.ts';
import { readFeed, feedTitle } from '../page/feed.ts';
import { isSticker } from '../page/stickers.ts';
import { upgradePins } from '../page/sticker-pin.ts';
import { isSectionPhoto } from '../page/section-photo.ts';
import { sectionLook } from '../page/section-look.ts';
import { sections, variantOf, type SectionKind as Kind } from '../page/sections.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

export type { Kind };

export const sectionsOf = (page: StoredPage | undefined): PageNode[] =>
	Array.isArray(page?.value.sections) ? (page!.value.sections as PageNode[]) : [];

export function kindOf(node: PageNode): Kind {
	const base = sectionKind(node as never);
	return variantOf(node.preset, base) ?? base;
}

/** Sections that are not the profile: what the page stacks. */
export const contentOf = (page: StoredPage | undefined) =>
	sectionsOf(page).filter(
		(node) => !isSticker(node) && !isSectionPhoto(node) && kindOf(node) !== 'profile'
	);

export const holdsCards = (node: PageNode | undefined) =>
	!!node && sections[kindOf(node)].cards !== 'none';

export const profileOf = (page: StoredPage | undefined) =>
	sectionsOf(page).find((node) => kindOf(node) === 'profile');

export type ProfilePosition = 'top' | 'side' | 'none';

export function profilePosition(page: StoredPage | undefined): ProfilePosition {
	const node = profileOf(page);
	if (!node) return 'none';
	return obj(node.presentation).position === 'side' ? 'side' : 'top';
}

/** A Heading element: a `section` card (plain text, heading presentation). */
export function isHeading(node: PageNode): boolean {
	return matchCoreCard(node)?.type === 'section';
}

/** A section is called by the Heading element it starts with, else by its kind. */
export function sectionName(node: PageNode): string {
	if (isSticker(node)) return 'Sticker';
	const name = sectionLook(node).name;
	if (name) return name.trim();
	const kind = kindOf(node);
	const children = childrenOf(node);
	const first =
		sections[kind].view === 'grid'
			? children.find((child) => cellOf(child, 'wide').y === 0 && cellOf(child, 'wide').x === 0)
			: children[0];
	const text = first && isHeading(first) ? String(obj(first.content).text ?? '').trim() : '';
	// A list keeps its stored label (it is published above it): that is its name.
	const label = typeof node.label === 'string' ? node.label.trim() : '';
	const feed = kind === 'list' && readFeed(node);
	return (
		text ||
		label ||
		(feed && feedTitle(feed)) ||
		(kind === 'links' || kind === 'list' ? 'List' : kind === 'grid' ? 'Grid' : sections[kind].name)
	);
}

export interface Cell {
	x: number;
	y: number;
	width: number;
	height: number;
}

const int = (value: unknown, fallback: number) =>
	typeof value === 'number' && Number.isInteger(value) ? value : fallback;

/** A child's cell in one arrangement (a missing `wide` reads as `default`, as renderers do). */
export function cellOf(node: PageNode, arrangement: 'default' | 'wide'): Cell {
	const placement = obj(node.placement);
	const narrow = obj(placement.default);
	const cell = arrangement === 'wide' ? obj(placement.wide ?? placement.default) : narrow;
	return {
		x: int(cell.x, 0),
		y: int(cell.y, 0),
		width: int(cell.width, arrangement === 'wide' ? 2 : 4),
		height: int(cell.height, arrangement === 'wide' ? 2 : 4)
	};
}

// ---------------------------------------------------------------------------------------------
// Section labels → Heading elements (round 3: no section headings)

/**
 * The commands that turn stored section labels into Heading elements, for one document:
 * - a grid with a label gets a full-width Heading at its top (both arrangements), every card one
 *   row lower; a links column gets one as its first row;
 * - the label is then removed from that section (`setStyle` with `label: null`): the same text
 *   now stands in the Heading;
 * - lists and text sections keep their label as stored. A list's label is published (the `<h2>`
 *   above it, `atmo/view/Row.svelte`), and neither a Heading element nor a text section above
 *   would draw it the same, so nothing is moved and nothing is written for them. A text
 *   section's label is not drawn; keeping it costs nothing. The editor shows a list's label as
 *   its name;
 * - a site converted from legacy records (`origin: 'legacy'`) keeps its labels: they were never
 *   shown, and its first save writes exactly what `migrate()` gives.
 *
 * Changes stored records: the next save writes them (spec E5 step 5, listed in the PR).
 * Labels of grids the editor does not arrange (custom layouts) are kept: they are not edited here.
 */
export function unlabelCalls(doc: PageDocument): CommandCall[] {
	const calls: CommandCall[] = [];
	// A converted legacy site never showed its section names (the renderer hides them), and its
	// first save must write what `migrate()` gives: its labels stay as they are, unseen.
	if (doc.origin !== 'stored') return calls;
	const heading = coreCardType('section')!;
	for (const page of doc.pages) {
		const taken = new Set<string>();
		const walk = (nodes: PageNode[]) => {
			for (const node of nodes) {
				taken.add(node.id);
				walk(childrenOf(node));
			}
		};
		walk(sectionsOf(page));
		for (const section of sectionsOf(page)) {
			const label = typeof section.label === 'string' ? section.label.trim() : '';
			if (!label) continue;
			const kind = kindOf(section);
			const editable = kind === 'grid' ? isEditableGrid(section) : true;
			// Only grids and links columns move their label into a Heading; every other section keeps it.
			if ((kind !== 'grid' && kind !== 'links') || !editable) continue;
			{
				let id = `${section.id}-heading`;
				for (let n = 2; taken.has(id); n++) id = `${section.id}-heading-${n}`;
				taken.add(id);
				const made = newCardNode(
					heading,
					{ text: label, verticalAlign: 'bottom', textSize: 1 },
					{
						id,
						page: page.key ?? page.rkey,
						did: doc.did,
						color: 'transparent',
						...(kind === 'grid'
							? {
									placement: {
										$type: 'page.atmo.placement#gridCell',
										default: { x: 0, y: 0, width: 8, height: 2 },
										wide: { x: 0, y: 0, width: 8, height: 1 }
									} as PageNode['placement']
								}
							: {})
					}
				);
				if ('error' in made) continue;
				if (kind === 'grid') {
					// Every card one heading lower, in both arrangements, as one raw command each.
					for (const arrangement of ['default', 'wide'] as const) {
						const rows = arrangement === 'wide' ? 1 : 2;
						const cells = childrenOf(section).map((child) => {
							const cell = cellOf(child, arrangement);
							return { node: child.id, cell: { ...cell, y: cell.y + rows } };
						});
						if (cells.length)
							calls.push({ name: 'setCells', args: { page: page.rkey, arrangement, cells } });
					}
				}
				calls.push({
					name: 'insertNode',
					args: { page: page.rkey, node: made.node, parent: section.id, index: 0 }
				});
			}
			calls.push({
				name: 'setStyle',
				args: { page: page.rkey, node: section.id, style: {}, label: null }
			});
		}
	}
	return calls;
}

/** A new, empty cards section. */
export const newGrid = (id: string) => blankSection('grid', id);

// Kit stamps a new updatedAt on every attempt. Compare everything else, including
// nested content and media, regardless of the PDS's JSON object key order.
function pageBody(record: unknown) {
	return JSON.stringify({ ...obj(record), updatedAt: undefined }, (_, value) =>
		value && typeof value === 'object' && !Array.isArray(value)
			? Object.fromEntries(
					Object.keys(value)
						.sort()
						.map((key) => [key, value[key]])
				)
			: value
	);
}

/**
 * Opens a document in the core editor with stored section labels already converted (not an undo
 * step). The records as read are marked as stored afterwards, so the converted pages count as
 * changed and the next save writes them; nothing else is written.
 */
export function openEditor(
	host: PageHost,
	doc: PageDocument,
	options?: PageEditorOptions
): CorePageEditor {
	// On a first save Kit may adopt a page CID it just read, assuming an interrupted
	// migration. Another tab can have published that page since the site check. Only
	// retry pages this editor already holds; replacing others needs explicit Overwrite.
	let firstSave: PageDocument | undefined;
	const unknownPage = (collection: string, rkey: string, swap?: string | null) => {
		if (!firstSave || collection !== 'page.atmo.page' || !swap) return false;
		const known = [...firstSave.pages, ...firstSave.deleted].find((item) => item.rkey === rkey);
		return known?.cid !== swap;
	};
	const repo = { ...host.repo };
	if (host.repo.putRecord)
		repo.putRecord = async (input) => {
			// Drafts and edits from before pins changed shape can still hold one a PDS refuses.
			const record =
				input.collection === 'page.atmo.page' ? upgradePins(input.record) : input.record;
			if (unknownPage(input.collection, input.rkey, input.swapRecord)) {
				// A refresh after the page write but before site/self loses the in-memory CID.
				// An identical page needs no write. Never replace a different or moving target.
				const saved = await host.repo.getRecord(input.repo, input.collection, input.rkey);
				if (!saved || saved.cid !== input.swapRecord || pageBody(saved.value) !== pageBody(record))
					throw new Error('InvalidSwap');
				return { uri: saved.uri, cid: saved.cid };
			}
			return host.repo.putRecord!({ ...input, record });
		};
	if (host.repo.deleteRecord)
		repo.deleteRecord = async (input) => {
			if (unknownPage(input.collection, input.rkey, input.swapRecord))
				throw new Error('InvalidSwap');
			return host.repo.deleteRecord!(input);
		};
	const editor = createPageEditor({ ...host, repo }, convert(recoverDrawings(doc)), options);
	markStored(doc);
	return {
		...editor,
		async save() {
			const { doc: current, saving } = editor.get();
			if (saving || current.site.cid) return editor.save();
			firstSave = current;
			try {
				return await editor.save();
			} finally {
				firstSave = undefined;
			}
		}
	};
}

/** The document with stored section labels converted (unchanged when there are none). */
export function convert(doc: PageDocument): PageDocument {
	const calls = unlabelCalls(doc);
	if (!calls.length) return doc;
	const result = applyCalls(doc, calls);
	return result.failed ? doc : result.doc;
}
