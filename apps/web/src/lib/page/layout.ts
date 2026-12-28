/**
 * A page's stored nodes as the view tree the renderer draws (`ViewNode`): sections become grids,
 * flows and the profile; every other node becomes a leaf through the card registry.
 *
 * A leaf is drawn by the card type the registry matches. Until step 4c moves the views off `Item`,
 * every type is bridged: its leaf is the one `readNode` builds (`bridge/cards.ts`). A node no type
 * matches shows its stored fallback, or nothing (spec §2.4).
 */
import type { AnyCardType, CardRegistry, PageNode } from '@atmo-dev/kit/page';
import type { AnyNode } from './bridge/item.ts';
import { isPlaced } from './bridge/item.ts';
import { blockOptions } from './blocks.ts';
import { pictureHidden } from './header.ts';
import { isBoard } from './board.ts';
import { sectionLook, publicLook } from './section-look.ts';
import { sections, variantOf } from './sections.ts';
import { STICKER } from './stickers.ts';
import { SECTION_PHOTO } from './section-photo.ts';
import { readFrame } from './image-frame.ts';
import { isSocialGroup } from './social.ts';
import type { Leaf, ViewNode } from './types.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value !== '' ? value : undefined;
const typeOf = (value: unknown) => str(obj(value).$type);

/** Preview and publication must agree on empty sections before assigning Canvas gestures. */
export function hasSectionContent(
	kind: string,
	children: boolean,
	label?: string,
	canvas?: unknown
) {
	if (kind === 'card') return children;
	if (kind !== 'grid' && kind !== 'canvas') return true;
	const objects = obj(canvas).objects;
	return children || !!label || (kind === 'canvas' && Array.isArray(objects) && objects.length > 0);
}

export interface LayoutContext {
	cards: CardRegistry;
	/** The leaf a node of a matched type is drawn as (bridged types: `readNode`'s). */
	leaf(node: PageNode, type: AnyCardType): Leaf | null;
	/** The leaf of a node no type matches: its stored fallback, or null for nothing. */
	fallback(node: PageNode): Leaf | null;
	/**
	 * The page was converted from legacy records: its grids get the legacy renderer's overlap
	 * repair, and its section labels stay hidden (a legacy section's name was never shown).
	 */
	repair?: (children: AnyNode[]) => void;
}

const widthOf = (node: AnyNode) => {
	const width = obj(node.style).width;
	return width === 'narrow' || width === 'full' ? width : undefined;
};

/** A node as a leaf: its card type's, or its fallback's when no type matches. */
function toLeaf(node: AnyNode, ctx: LayoutContext): Leaf | null {
	const page = node as unknown as PageNode;
	const { type } = ctx.cards.match(page);
	return type ? ctx.leaf(page, type) : ctx.fallback(page);
}

function toView(node: AnyNode, ctx: LayoutContext, top: boolean): ViewNode | null {
	if (typeOf(node.content) === 'page.atmo.content#profile') {
		return {
			type: 'profile',
			...(pictureHidden({ style: node.style }) && { hidePicture: true }),
			id: node.id,
			...(obj(node.style).imageFrame ? { imageFrame: readFrame(node.style) } : {}),
			position: obj(node.presentation).position === 'side' ? 'side' : 'top'
		};
	}
	const repair = !!ctx.repair;
	const children = Array.isArray(node.children) ? node.children : undefined;
	const container = node.kind === 'container' || (node.kind !== 'leaf' && !!children);
	// A list, or a container inside a grid cell, is drawn as one unit.
	if (!container || node.generatedChildren || !top) return toLeaf(node, ctx);

	const layout = obj(node.layout);
	// A hidden top-level section never gets here. A nested one is still drawn by the page, so
	// keep its stored hint for share images, which must not print it.
	const hidden = sectionLook({ style: node.style }).hidden ? { hidden: true as const } : {};
	const base = typeOf(layout) === 'page.atmo.layout#grid' ? 'grid' : 'links';
	const sectionKind = variantOf(node.preset, base);
	if (sections[sectionKind ?? base].view === 'grid') {
		const placed = (children ?? []).every(isPlaced);
		if (placed && children) ctx.repair?.(children);
		const narrow = Number(obj(layout.default).columns) || 4;
		return {
			type: 'grid',
			...hidden,
			...(sectionKind && { sectionKind }),
			id: node.id,
			label: repair ? undefined : str(node.label),
			rows: layout.rows === 'square' ? 'square' : 'auto',
			columns: { narrow, wide: Number(obj(layout.wide).columns) || narrow },
			placed,
			...(placed && isBoard(node) && { board: true as const }),
			...(sectionKind === 'canvas' && { canvas: obj(node.style).canvas ?? {} }),
			children: (children ?? [])
				.map((child) => toLeaf(child, ctx))
				.filter((leaf): leaf is Leaf => leaf !== null),
			width: widthOf(node)
		};
	}
	// `#flow`, and the fallback for a layout this renderer does not know.
	const flow = typeOf(layout) === 'page.atmo.layout#flow' ? layout : {};
	const align = flow.align;
	return {
		type: 'flow',
		...hidden,
		...(sectionKind && { sectionKind, options: blockOptions({ style: node.style }) }),
		id: node.id,
		label: repair ? undefined : str(node.label),
		horizontal: flow.direction === 'horizontal',
		wrap: flow.wrap === true,
		align: align === 'start' || align === 'center' || align === 'end' ? align : undefined,
		children: (children ?? [])
			.map((child) =>
				Array.isArray(child.children) &&
				!child.generatedChildren &&
				!isSocialGroup(child as unknown as PageNode) &&
				// Like social icons, Margin's nested lists render together as a single card.
				ctx.cards.match(child as unknown as PageNode).type?.type !== 'margin'
					? toView(child, ctx, true)
					: toLeaf(child, ctx)
			)
			.filter((child): child is ViewNode => child !== null),
		width: widthOf(node)
	};
}

/** The sections of a page as the view draws them. */
export function pageSections(nodes: AnyNode[], ctx: LayoutContext): ViewNode[] {
	return nodes
		.map((node) => {
			const look = sectionLook({ style: node.style });
			if (look.hidden || node.preset === STICKER || node.preset === SECTION_PHOTO) return null;
			const view = toView(node, ctx, true);
			const frame = publicLook(look);
			if (view && view.type !== 'profile' && frame) {
				view.frame = frame;
				if (frame.width) view.width = frame.width === 'narrow' ? 'narrow' : undefined;
			}
			return view;
		})
		.filter((node): node is ViewNode => node !== null)
		.filter(
			(node) =>
				(node.type !== 'grid' && node.type !== 'flow') ||
				hasSectionContent(
					node.sectionKind ?? node.type,
					!!node.children.length,
					node.label,
					node.type === 'grid' ? node.canvas : undefined
				)
		);
}

/** Every leaf of a view tree, in page order. */
export function leaves(nodes: ViewNode[], out: Leaf[] = []): Leaf[] {
	for (const node of nodes) {
		if (node.type === 'leaf') out.push(node);
		else if (node.type !== 'profile') leaves(node.children, out);
	}
	return out;
}
