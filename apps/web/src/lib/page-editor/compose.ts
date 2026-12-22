import type { PageNode } from '@atmo-dev/kit/page';
import {
	everyId,
	isEditableGrid,
	pasteNodes,
	tasksOf,
	type StoredPage
} from '@atmo-dev/kit/page-editor/core';
import { tick } from 'svelte';
import { cellOf, contentOf, kindOf, newGrid, type Cell } from './document.ts';
import type { EditorState } from './editor.svelte.ts';
import { blockOptions } from '../page/blocks.ts';
import { preferences } from '../page/media-layout.ts';
import { gallerySources, configuredFeed } from '../page/feed.ts';
import { isConnected } from './integrations.ts';
import { dropCard, isCanvas, placeCard } from '../page/canvas.ts';
import { elementOf, fits, type Element } from './registry.ts';

// Only top-level card sections. The children of e.g. a Split have roles and aren't interchangeable.
export function cardSection(section: PageNode) {
	const kind = kindOf(section);
	return (
		!section.generatedChildren &&
		(kind === 'grid' ? isEditableGrid(section) : ['links', 'gallery', 'carousel'].includes(kind))
	);
}

/** An immutable Kit document snapshot, held in this editor only. Never serialize it to the clipboard. */
export function cardOf(ed: EditorState, id = ed.selected) {
	const at = id && ed.find(id);
	if (!at || !at.parent || at.path.length !== 2 || !transferable(at.parent)) return;
	const type = ed.typeOf(at.node);
	const element = ed.elementOf(at.node) ?? elementOf(type?.cardType);
	if (!element || !type) return;
	return {
		did: ed.did,
		page: ed.open,
		source: at.parent.id,
		node: at.node,
		element,
		type,
		tasks: tasksOf(ed.doc, ed.page, everyId([at.node]))
	};
}
export type Card = NonNullable<ReturnType<typeof cardOf>>;
export type Destination = {
	page: string;
	section?: string;
	index?: number;
	point?: { x: number; y: number };
};
/** Tiles and Carousel share the same card and grouped-source capabilities. */
export function cardKind(section: PageNode) {
	const kind = kindOf(section);
	return kind === 'gallery' && preferences(blockOptions(section)).layout === 'Grid'
		? 'carousel'
		: kind;
}
export function fitsSection(section: PageNode, element: Element) {
	return fits(cardKind(section), element);
}
function transferable(section: PageNode) {
	return (
		cardSection(section) ||
		(isCanvas(section) && !section.generatedChildren && !isConnected(section))
	);
}
/** Unlike the picker, a move or a layout change has the actual sources to check. */
export function fitsCard(kind: ReturnType<typeof kindOf>, element: Element, node: PageNode) {
	return (
		fits(kind, element) &&
		(kind !== 'gallery' ||
			element.type.cardType !== 'liveFeed' ||
			gallerySources(configuredFeed(node)?.sources ?? []))
	);
}
export function accepts(section: PageNode, card: Card) {
	return transferable(section) && fitsCard(cardKind(section), card.element, card.node);
}

// A Canvas host and its child leave together. Keep the rest of the board's pending uploads.
export function withoutCanvasCard(ed: EditorState, parent: PageNode, node: PageNode) {
	const gone = everyId([node]);
	return {
		page: ed.open,
		node: dropCard(parent, node.id),
		tasks: tasksOf(ed.doc, ed.page, everyId([parent])).filter((task) => !gone.has(task.node))
	};
}

export function destinations(ed: EditorState, card: Card) {
	return ed.pages.flatMap<Destination & { label: string }>((page) => {
		const content = contentOf(page);
		const prefix = page.rkey === ed.open ? '' : `${ed.pageTitle(page)} · `;
		if (!content.length)
			return [{ page: page.rkey, section: undefined, label: prefix + 'New grid' }];
		return content.flatMap((section, i) => {
			if ((card.page === page.rkey && card.source === section.id) || !accepts(section, card))
				return [];
			return [
				{
					page: page.rkey,
					section: section.id,
					label: `${prefix}${i + 1}. ${ed.sectionName(section)}`
				}
			];
		});
	});
}

// Never compact or push existing cards. Prefer the free place nearest the drop or the old
// placement, then try just the possible collision boundaries (including below the last row).
export function freeCell(
	card: { type: Card['type']; node?: PageNode },
	section: PageNode,
	arrangement: EditorState['arrangement'],
	point?: Destination['point']
): Cell {
	const old = card.node?.placement && cellOf(card.node, arrangement);
	const size = arrangement === 'wide' ? card.type.size?.wide?.default : card.type.size?.default;
	const bounded = (n: number, max: number) =>
		Number.isInteger(n) ? Math.min(max, Math.max(1, n)) : 4;
	const width = bounded(old?.width ?? size?.width ?? 4, 8);
	const height = bounded(old?.height ?? size?.height ?? 4, 1000);
	const occupied = (section.children ?? []).map((node) => cellOf(node, arrangement));
	const free = (x: number, y: number) =>
		Number.isSafeInteger(x) &&
		Number.isSafeInteger(y) &&
		x >= 0 &&
		x + width <= 8 &&
		y >= 0 &&
		y <= 10000 &&
		!occupied.some(
			(b) => x < b.x + b.width && b.x < x + width && y < b.y + b.height && b.y < y + height
		);
	if (point) {
		// The free place nearest the pointer, on the grid's own steps (`dropOf`): column pairs,
		// and row pairs on a phone. The row below the last card is always free.
		const rows = arrangement === 'wide' ? 1 : 2;
		const at = { x: point.x - width / 2, y: point.y - height / 2 };
		const last = Math.max(0, Math.ceil(at.y), ...occupied.map((c) => c.y + c.height)) + rows;
		let best: { x: number; y: number; far: number } | undefined;
		for (let y = 0; y <= last; y += rows) {
			for (let x = 0; x <= 8 - width; x += 2) {
				const far = (x - at.x) ** 2 + (y - at.y) ** 2;
				if ((!best || far < best.far) && free(x, y)) best = { x, y, far };
			}
		}
		if (best) return { x: best.x, y: best.y, width, height };
	}
	if (old && free(old.x, old.y)) return { ...old, width, height };
	for (const y of [0, ...occupied.map((c) => c.y + c.height).sort((a, b) => a - b)]) {
		for (let x = 0; x <= 8 - width; x++) if (free(x, y)) return { x, y, width, height };
	}
	throw new Error('There’s no room in this grid.');
}

function placed(
	card: Card,
	section: PageNode,
	arrangement: EditorState['arrangement'],
	point?: Destination['point']
) {
	const node = { ...card.node };
	if (kindOf(section) !== 'grid' && !isCanvas(section)) delete node.placement;
	else
		node.placement = {
			...node.placement,
			$type: 'page.atmo.placement#gridCell',
			wide: {
				...node.placement?.wide,
				...freeCell(card, section, 'wide', arrangement === 'wide' ? point : undefined)
			},
			default: {
				...node.placement?.default,
				...freeCell(card, section, 'default', arrangement === 'default' ? point : undefined)
			}
		};
	return node;
}

function targetFor(page: StoredPage, id?: string) {
	const content = contentOf(page);
	return content.length ? content.find((s) => s.id === id) : undefined;
}

export function revealCard(ed: EditorState, id: string) {
	const page = ed.open;
	void tick().then(() => {
		if (typeof document === 'undefined' || ed.open !== page || ed.selected !== id) return;
		const el = document.querySelector<HTMLElement>(
			`[data-section] [data-node="${CSS.escape(id)}"]`
		);
		el?.focus({ preventScroll: true });
		el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	});
}

/** Moves remove first so the same-page id remains free. Kit remaps collisions, descendants
 * and upload tasks for a copy or a different page. Any failed step rolls back the transaction. */
export function transfer(ed: EditorState, card: Card, to: Destination, mode: 'move' | 'copy') {
	const page = ed.pages.find((p) => p.rkey === to.page);
	const moving = mode === 'move';
	if (!page || ed.did !== card.did || ed.publish !== 'idle' || ed.preview) return;
	const source = moving ? ed.find(card.node.id) : undefined;
	if (
		moving &&
		(ed.open !== card.page || source?.node !== card.node || source.parent?.id !== card.source)
	)
		return ed.say('The card changed. Try moving it again.');
	const empty = !contentOf(page).length && to.section === undefined;
	const section = empty ? newGrid(ed.core.freeId(page.rkey)) : targetFor(page, to.section);
	if (!section || !accepts(section, card))
		return ed.say(`Choose a section that accepts ${card.element.name.toLowerCase()} cards.`);
	const same = card.page === to.page && card.source === section.id;
	if (moving && same) return;
	const tx = ed.core.transaction();
	try {
		const node = placed(
			card,
			section,
			ed.gridArrangement(section),
			isCanvas(section) ? undefined : to.point
		);
		if (empty && 'error' in tx.run('insertNode', { page: page.rkey, node: section }))
			throw new Error('Could not create a grid.');
		if (moving) {
			const removed =
				source?.parent && isCanvas(source.parent)
					? tx.run('replaceNode', withoutCanvasCard(ed, source.parent, card.node))
					: tx.run('removeNode', { page: card.page, node: card.node.id });
			if ('error' in removed) throw new Error('Could not move this item.');
		}
		const index =
			to.index ??
			(same ? (section.children ?? []).findIndex((n) => n.id === card.node.id) + 1 : undefined);
		const { calls, skipped } = pasteNodes(
			ed.doc,
			{ $type: 'page.atmo.clipboard', did: card.did, nodes: [node], tasks: card.tasks },
			{ page: page.rkey, parent: section.id, index }
		);
		const call = calls[0];
		if (skipped.length || call?.name !== 'insertNode')
			throw new Error('Could not copy the whole card.');
		// Kit appends a numbered suffix on collisions. A full-length source id has no
		// room for that suffix. Only rewrite the fresh paste payload, never the source.
		function shorten(child: PageNode) {
			if (child.id.length > 64 && call.name === 'insertNode') {
				const id = crypto.randomUUID();
				for (const task of call.args.tasks ?? [])
					if (task.node === child.id && task.kind !== 'reuploadIcon') task.node = id;
				child.id = id;
			}
			child.children?.forEach(shorten);
		}
		shorten(call.args.node);
		const result = isCanvas(section)
			? tx.run('replaceNode', {
					page: page.rkey,
					node: placeCard(
						section,
						call.args.node,
						to.point ?? (ed.open === page.rkey ? ed.canvasCenter.get(section.id) : undefined)
					),
					tasks: [...tasksOf(ed.doc, page, everyId([section])), ...(call.args.tasks ?? [])]
				})
			: tx.run('insertNode', call.args);
		if ('error' in result) throw new Error('Could not add this item here.');
		tx.commit();
		const id = call.args.node.id;
		ed.slot = null;
		if (page.rkey === ed.open) {
			ed.select(id);
			revealCard(ed, id);
		} else {
			if (moving) ed.select(null);
			ed.settingsOpen = false;
		}
		const name = page.rkey === ed.open ? ed.sectionName(section) : ed.pageTitle(page);
		ed.say(same ? 'Card duplicated' : `${moving ? 'Moved' : 'Copied'} to ${name}`, {
			label: 'Undo',
			run: () => ed.undo()
		});
		return id;
	} catch (error) {
		tx.cancel();
		ed.say(error instanceof Error ? error.message : 'Could not transfer this card.');
	}
}

export function duplicateCard(ed: EditorState, card: Card) {
	return transfer(ed, card, { page: card.page, section: card.source }, 'copy');
}
