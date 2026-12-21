/** A single responsive edition of a placed Grid. Cells are in the same eight
 * square tracks as GridBaseCard. No DOM, image bytes, theme CSS or renderer. */
import { isBoard } from './board.ts';
import { blockOptions } from './blocks.ts';
import { mediaSection, type MiniMedia } from './miniature-media.ts';
import {
	isRows,
	linkRows,
	listRows,
	openingRows,
	textRows,
	type MiniRows
} from './miniature-rows.ts';
import { bindingView, configuredFeed, feedView } from './feed.ts';
import { variantOf } from './sections.ts';
import { isSocialGroup } from './social.ts';
import type { PageNode } from '@atmo-dev/kit/page';
import { detectPlatform, platformsData } from './platforms.ts';
import { profileStyle, type HeaderLook } from './header.ts';
import { readPlacement, isPlaced, toLeaf, type AnyNode, type ItemContext } from './bridge/item.ts';
import { miniCard, type MiniCard } from './cards/miniature.ts';
import { sectionLook } from './section-look.ts';
import { isSectionPhoto } from './section-photo.ts';
import { isSticker } from './stickers.ts';
import type { Leaf, ViewNode } from './types.ts';

/** A combined masthead may show a picture even without a separate profile. */
export function showsIdentity(header: HeaderLook | undefined, profile: boolean) {
	return profileStyle(header) !== 'hidden' && (profile || !!(header && !header.separate));
}

export type Box = { x: number; y: number; w: number; h: number };
export type MiniGrid = {
	phone: boolean;
	columns: number;
	rows: number;
	cells: (Box & { card: MiniCard })[];
};

/** Select the opening rows, never repack them. Trim only the outer whitespace
 * so a lone card or a section with a large leading gap remains legible.
 * null means no renderable leaves; undefined means a visible but unsuitable grid. */
function minimize<T>(
	nodes: T[],
	phone: boolean,
	position: (node: T) => ReturnType<typeof readPlacement>['position'],
	read: (node: T) => Leaf | null
): MiniGrid | null | undefined {
	const placed = nodes
		.map((node) => {
			const i = position(node);
			return phone
				? { x: i.mobileX, y: i.mobileY, w: i.mobileW, h: i.mobileH, node }
				: { x: i.x, y: i.y, w: i.w, h: i.h, node };
		})
		.filter(
			({ x, y, w, h }) =>
				[x, y, w, h].every(Number.isSafeInteger) &&
				x >= 0 &&
				y >= 0 &&
				y < 1_000_000 &&
				w > 0 &&
				h > 0 &&
				x + w <= 8
		)
		.sort((a, b) => a.y - b.y || a.x - b.x);
	if (!placed.length) return;
	let top: number | undefined;
	const depth = phone ? 20 : 10;
	const cells: MiniGrid['cells'] = [];
	const images = new Set<string>();
	let rows = 0;
	for (const { x, y, w, h, node } of placed) {
		if ((top !== undefined && y - top >= depth) || cells.length >= 16) break;
		const leaf = read(node);
		if (!leaf) continue;
		top ??= y;
		const row = y - top;
		const card = miniCard(leaf);
		// Keep the cell even if the bounded media budget is exhausted.
		if ('image' in card && card.image) {
			if (images.size >= 5 && !images.has(card.image.cid)) card.image = undefined;
			else images.add(card.image.cid);
		}
		cells.push({ x, y: row, w, h: Math.min(h, depth - row), card });
		rows = Math.max(rows, Math.min(depth, row + h));
	}
	if (!cells.length) return null;
	// Drop the entire projection, not just Auto's preference: the previous
	// layout can itself be Bento, in which case it must draw its useful tiles.
	const area = (list: Box[]) => list.reduce((sum, cell) => sum + cell.w * cell.h, 0);
	const left = Math.min(...cells.map((c) => c.x));
	for (const cell of cells) cell.x -= left;
	const columns = Math.max(...cells.map((c) => c.x + c.w));
	const occupied = area(cells);
	// Require at least one full track of content, not a few isolated notes.
	if (cells.length < 3 || occupied < 8 || occupied * 3 < columns * rows) return;
	const useful = cells.filter(({ card }) => {
		if (card.kind === 'photo') return !!card.image;
		if (card.kind === 'player') return !!(card.title || card.image);
		if (card.kind === 'link') return !!(card.title || card.host || card.image);
		if (card.kind === 'text' || card.kind === 'button') return !!card.text;
		// Most drawings have only a generic pen mark outside the live page.
		return card.kind !== 'fallback' && card.kind !== 'drawing';
	});
	if (useful.length * 2 <= cells.length || area(useful) * 2 <= occupied) return;
	return { phone, columns, rows, cells };
}

/** A music grid can use its first row as the page masthead. The export
 * already prints that exact identity, so give the release the full space. */
export function openingDetails(
	opening: MiniGrid | MiniMedia | MiniRows,
	name: string,
	description?: string
) {
	if (isRows(opening)) {
		const rows = openingRows(opening, name, description);
		return rows ? { rows } : {};
	}
	if ('cards' in opening) return { media: opening };
	const { cells, columns } = opening;
	const last = cells.at(-1)!;
	if (
		last.card.kind === 'player' &&
		last.w === columns &&
		cells
			.slice(0, -1)
			.every(
				({ card, y, h }) =>
					y + h <= last.y &&
					card.kind === 'text' &&
					card.surface === 'transparent' &&
					(card.text === name || card.text === description)
			)
	)
		return { grid: { ...opening, rows: last.h, cells: [{ ...last, y: 0 }] } };
	return { grid: opening };
}

/** A Text section that is only the masthead may hand over to the rows below it.
 * `openingRows` decides. Nothing else ever reads past the opening section. */
function withNext(text: MiniRows | undefined, rest: () => unknown) {
	const next = text && (rest() as object | undefined);
	if (text && isRows(next) && next.kind !== 'text') text.next = next;
	return text;
}

/** The owner button gets only the existing published view. */
export function viewMiniature(sections: ViewNode[]): MiniGrid | MiniMedia | MiniRows | undefined {
	for (const [index, section] of sections.entries()) {
		if (section.type === 'profile') continue;
		if (section.type === 'leaf') {
			if (section.hidden) continue;
			if (section.body.kind === 'list')
				return listRows(section, section.body.view, section.frame ?? {}, true);
			return withNext(textRows(section, section.frame ?? {}, true), () =>
				viewMiniature(sections.slice(index + 1))
			);
		}
		if (section.type === 'flow') {
			const kind = section.sectionKind;
			const children = section.children.filter((child) => child.type !== 'leaf' || !child.hidden);
			if (!children.length && !section.label) continue;
			if (!kind)
				return linkRows(
					children.map((node) => (node.type === 'leaf' ? node : null)),
					section,
					section.frame ?? {},
					true
				);
			if (kind !== 'gallery' && kind !== 'carousel') return;
			return mediaSection(
				kind,
				children.slice(0, 5).map((node) => (node.type === 'leaf' ? node : null)),
				section.options ?? {},
				section.frame ?? {},
				true
			);
		}
		if (section.board || section.sectionKind === 'canvas') return;
		const children = section.children.filter((leaf) => !leaf.hidden);
		if (!children.length && !section.label) continue;
		if (!section.placed) return;
		return (
			minimize(
				children,
				true,
				(leaf) => leaf.item,
				(leaf) => leaf
			) ?? undefined
		);
	}
}

/** OG and confirmed editor snapshots have stored records, not rendered views.
 * Reuse the published leaf reader, without tasks, live data or a page load. */
export function storedMiniature(
	nodes: AnyNode[],
	lookThemes: ItemContext['lookThemes'],
	phone: boolean,
	repair?: (children: AnyNode[]) => void
): MiniGrid | MiniMedia | MiniRows | undefined {
	const ctx: ItemContext = {
		did: '',
		todo: [],
		lookThemes,
		platformHex: (platform) => platformsData[platform]?.hex,
		detectPlatform
	};
	for (const [index, node] of nodes.entries()) {
		const { style, preset } = node;
		const look = sectionLook({ style });
		if (
			look.hidden ||
			isSticker({ preset }) ||
			isSectionPhoto({ preset }) ||
			(node.content as { $type?: string })?.$type === 'page.atmo.content#profile'
		)
			continue;
		if (preset === 'canvas' || isBoard(node)) return;
		const slim = phone || (look.width ?? (node.style as { width?: string })?.width) === 'narrow';
		if (node.generatedChildren) {
			const leaf = toLeaf(node, ctx);
			if (!leaf) continue;
			const feed = configuredFeed(node as unknown as PageNode);
			return listRows(
				leaf,
				feedView(feed?.presentation, bindingView(node as unknown as PageNode)),
				look,
				slim
			);
		}
		if (node.kind === 'leaf' || (node.kind !== 'container' && !Array.isArray(node.children))) {
			const leaf = toLeaf(node, ctx);
			if (!leaf) continue;
			return withNext(textRows(leaf, look, slim), () =>
				storedMiniature(nodes.slice(index + 1), lookThemes, phone, repair)
			);
		}
		const grid = (node.layout as { $type?: string })?.$type === 'page.atmo.layout#grid';
		// pageSections suppresses labels only for raw legacy conversions.
		const labeled = !repair && typeof node.label === 'string' && !!node.label;
		// Converted legacy records may overlap. Only the image route starts
		// with unrepaired placements; the published view already fixed its copy.
		let placed = Array.isArray(node.children) ? node.children : [];
		if (grid && repair && placed.every(isPlaced)) {
			placed = structuredClone(placed);
			repair(placed);
		}
		const children = placed.filter(
			({ style, preset }) =>
				!sectionLook({ style }).hidden && !isSticker({ preset }) && !isSectionPhoto({ preset })
		);
		if (!children.length && !labeled) continue;
		const narrow = phone || (look.width ?? (node.style as { width?: string })?.width) === 'narrow';
		if (grid) {
			if (!placed.every(isPlaced)) {
				if (!labeled && !children.some((child) => toLeaf(child, ctx))) continue;
				return;
			}
			const result = minimize(
				children,
				narrow,
				(child) => readPlacement(child).position,
				(child) => toLeaf(child, ctx)
			);
			if (result === null && !labeled) continue;
			return result ?? undefined;
		}
		if (!variantOf(preset, 'links')) {
			// A plain flow is a Links section. It ends at a nested section.
			const rows: (Leaf | null)[] = [];
			for (const child of children) {
				if (
					Array.isArray(child.children) &&
					!child.generatedChildren &&
					!isSocialGroup(child as unknown as PageNode)
				) {
					rows.push(null);
					break;
				}
				const leaf = toLeaf(child, ctx);
				if (leaf) rows.push(leaf);
			}
			if (!rows.length && !labeled) continue;
			const flow = (
				(node.layout as { $type?: string })?.$type === 'page.atmo.layout#flow' ? node.layout : {}
			) as { direction?: string; wrap?: boolean; align?: string };
			return linkRows(
				rows,
				{
					label: labeled ? (node.label as string) : undefined,
					horizontal: flow.direction === 'horizontal',
					wrap: flow.wrap === true,
					align: flow.align
				},
				look,
				narrow
			);
		}
		// pageSections drops unknown leaves without a fallback before the
		// opening window is selected. Nested sections and lists still count.
		const items: Leaf[] = [];
		for (const child of children) {
			if (child.generatedChildren || child.children) return;
			const leaf = toLeaf(child, ctx);
			if (leaf) items.push(leaf);
			if (items.length === 5) break;
		}
		if (!items.length && !labeled) continue;
		if (preset !== 'gallery' && preset !== 'carousel') return;
		return mediaSection(preset, items, blockOptions({ style }), look, narrow);
	}
}

/** Fit without stretching or changing track sizes. Margins and radii at the
 * reference page widths scale with the cells, including on narrow desktops. */
export function fitGrid(
	grid: MiniGrid,
	width: number,
	height: number,
	margin: number,
	radius: number
) {
	const unit = Math.min(width / grid.columns, height / grid.rows);
	const scale = (8 * unit) / (grid.phone ? 374 : 896);
	const inset = Math.min(unit * 0.18, margin * scale);
	return {
		width: unit * grid.columns,
		height: unit * grid.rows,
		cells: grid.cells.map(({ x, y, w, h, card }) => ({
			x: x * unit + inset,
			y: y * unit + inset,
			w: w * unit - 2 * inset,
			h: h * unit - 2 * inset,
			radius: Math.min(radius * scale, (Math.min(w, h) * unit - 2 * inset) / 2),
			card
		}))
	};
}
