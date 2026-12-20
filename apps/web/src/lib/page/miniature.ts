/** A single responsive edition of a placed Grid. Cells are in the same eight
 * square tracks as GridBaseCard. No DOM, image bytes, theme CSS or renderer. */
import { isBoard } from './board.ts';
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
 * so a lone card or a section with a large leading gap remains legible. */
function minimize<T>(
	nodes: T[],
	phone: boolean,
	position: (node: T) => ReturnType<typeof readPlacement>['position'],
	read: (node: T) => Leaf | null
): MiniGrid | undefined {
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
	const top = placed[0].y;
	const depth = phone ? 20 : 10;
	const cells: MiniGrid['cells'] = [];
	const images = new Set<string>();
	let rows = 0;
	for (const { x, y, w, h, node } of placed) {
		const row = y - top;
		if (row >= depth || cells.length >= 16) break;
		const leaf = read(node);
		const card: MiniCard = leaf ? miniCard(leaf) : { kind: 'fallback', surface: 'base', text: '' };
		// Keep the cell even if the bounded media budget is exhausted.
		if ('image' in card && card.image) {
			if (images.size >= 5 && !images.has(card.image.cid)) card.image = undefined;
			else images.add(card.image.cid);
		}
		cells.push({ x, y: row, w, h: Math.min(h, depth - row), card });
		rows = Math.max(rows, Math.min(depth, row + h));
	}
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
		if (card.kind === 'link') return !!(card.title || card.host || card.image);
		if (card.kind === 'text' || card.kind === 'button') return !!card.text;
		// Most drawings have only a generic pen mark outside the live page.
		return card.kind !== 'fallback' && card.kind !== 'drawing';
	});
	if (useful.length * 2 <= cells.length || area(useful) * 2 <= occupied) return;
	return { phone, columns, rows, cells };
}

/** The owner button gets only the existing published view. */
export function viewGrid(sections: ViewNode[]) {
	for (const section of sections) {
		if (section.type === 'profile') continue;
		if (section.type !== 'grid' || section.board || section.sectionKind === 'canvas') return;
		if (!section.children.length) continue;
		return section.placed
			? minimize(
					section.children,
					true,
					(leaf) => leaf.item,
					(leaf) => leaf
				)
			: undefined;
	}
}

/** OG and confirmed editor snapshots have stored records, not rendered views.
 * Reuse the published leaf reader, without tasks, live data or a page load. */
export function storedGrid(
	nodes: AnyNode[],
	lookThemes: ItemContext['lookThemes'],
	phone: boolean,
	repair?: (children: AnyNode[]) => void
) {
	const ctx: ItemContext = {
		did: '',
		todo: [],
		lookThemes,
		platformHex: (platform) => platformsData[platform]?.hex,
		detectPlatform
	};
	for (const node of nodes) {
		const { style, preset } = node;
		const look = sectionLook({ style });
		if (
			look.hidden ||
			isSticker({ preset }) ||
			isSectionPhoto({ preset }) ||
			(node.content as { $type?: string })?.$type === 'page.atmo.content#profile'
		)
			continue;
		if (
			(node.layout as { $type?: string })?.$type !== 'page.atmo.layout#grid' ||
			node.preset === 'canvas' ||
			isBoard(node) ||
			node.generatedChildren
		)
			return;
		if (!Array.isArray(node.children) || !node.children.length) continue;
		// Converted legacy records may overlap. Only the image route starts
		// with unrepaired placements; the published view already fixed its copy.
		let placed = node.children;
		if (repair && placed.every(isPlaced)) {
			placed = structuredClone(placed);
			repair(placed);
		}
		const children = placed.filter(
			({ style, preset }) =>
				!sectionLook({ style }).hidden && !isSticker({ preset }) && !isSectionPhoto({ preset })
		);
		if (!children.length) continue;
		if (!children.every(isPlaced)) return;
		return minimize(
			children,
			phone || (look.width ?? (node.style as { width?: string })?.width) === 'narrow',
			(child) => readPlacement(child).position,
			// A list, nested container or unsupported card keeps its cell, not its children.
			(child) => (child.generatedChildren || child.children ? null : toLeaf(child, ctx))
		);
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
		scale,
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
