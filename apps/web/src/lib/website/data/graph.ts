/**
 * The legacy editor's read path for `app.blento.node` (an experimental format a few repositories
 * hold instead of cards and sections) and its round trip through the node graph. Moved here from
 * `@blento/schema` unchanged; goes with the legacy editor (`docs/legacy-editor-removal.md`).
 */
import * as TID from '@atcute/tid';
import { generateNKeysBetween } from 'fractional-indexing';
import type { Item, SectionRecord } from '#lib/types.ts';

export interface Node {
	/** rkey (TID). */
	id: string;
	kind: 'document' | 'container' | 'leaf';
	/** Containing node id. null = page root. */
	parent: string | null;
	/** Order among siblings: a fractional-indexing key. */
	rank: string;
	page: string;
	content: { $type: string; [k: string]: unknown };
	layout?: { $type: string; [k: string]: unknown };
	style?: { tokens?: Record<string, string>; [k: string]: unknown };
	source?: unknown;
	version: number;
}

/** A stored `app.blento.node` record. */
export type NodeRecord = Omit<Node, 'id' | 'parent'> & {
	$type: 'app.blento.node';
	parent?: string;
	updatedAt?: string;
};

type V1Card = Pick<
	Item,
	| 'id'
	| 'cardType'
	| 'sectionId'
	| 'x'
	| 'y'
	| 'w'
	| 'h'
	| 'mobileX'
	| 'mobileY'
	| 'mobileW'
	| 'mobileH'
	| 'color'
	| 'rotation'
	| 'cardData'
	| 'page'
	| 'version'
>;
type V1Section = Pick<SectionRecord, 'id' | 'sectionType' | 'page' | 'index' | 'sectionData'>;

const CARD_CONTENT = 'app.blento.defs#card';
const CONTAINER_CONTENT = 'app.blento.defs#container';
const GRID_CELL_LAYOUT = 'app.blento.defs#gridCell';

interface MigrateOptions {
	/** Id generator for synthesized containers. Defaults to a TID. */
	genId?: () => string;
	/**
	 * Leaf ordering within a container.
	 *  - 'document' (default): sort by (y, x, id).
	 *  - 'input': keep the caller's array order (the read path, so DOM order matches).
	 */
	order?: 'document' | 'input';
}

/**
 * Structural transform: v1 sections + cards -> node graph. Does NOT run the coordinate ladder, so
 * coordinates pass through verbatim — callers reading already-normalized records (the live load
 * path) get the same geometry as stored.
 */
export function buildGraph(
	sections: V1Section[],
	cards: V1Card[],
	page: string,
	opts: MigrateOptions = {}
): Node[] {
	const genId = opts.genId ?? (() => TID.now());
	const nodes: Node[] = [];

	// 1. Sections -> container nodes, ordered by index. Synthesize a grid container if none exist.
	let sectionList = [...sections].sort((a, b) => a.index - b.index);
	if (sectionList.length === 0) {
		sectionList = [{ id: genId(), sectionType: 'grid', page, index: 0, sectionData: {} }];
	}
	const sectionIds = new Set(sectionList.map((s) => s.id));
	const sectionRanks = generateNKeysBetween(null, null, sectionList.length);
	sectionList.forEach((s, i) => {
		nodes.push({
			id: s.id,
			kind: 'container',
			parent: null,
			rank: sectionRanks[i],
			page,
			// Generic container fallback: containerType discriminates; sectionData spread as fields.
			content: { ...(s.sectionData ?? {}), $type: CONTAINER_CONTENT, containerType: s.sectionType },
			version: 1
		});
	});

	// Orphan cards (sectionId missing or dangling) go to the first grid container, else the first.
	const defaultContainerId =
		sectionList.find((s) => s.sectionType === 'grid')?.id ?? sectionList[0].id;

	// 2. Cards -> leaf nodes, grouped by parent container.
	const byParent = new Map<string, V1Card[]>();
	for (const c of cards) {
		const parent = c.sectionId && sectionIds.has(c.sectionId) ? c.sectionId : defaultContainerId;
		let group = byParent.get(parent);
		if (!group) {
			group = [];
			byParent.set(parent, group);
		}
		group.push(c);
	}

	for (const [parent, group] of byParent) {
		if ((opts.order ?? 'document') === 'document') {
			// Deterministic document order within a grid: by (y, x), then id as a tiebreaker.
			group.sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
		}
		const ranks = generateNKeysBetween(null, null, group.length);
		group.forEach((c, i) => {
			const cardData =
				c.cardData && typeof c.cardData === 'object' ? (c.cardData as Record<string, unknown>) : {};
			const node: Node = {
				id: c.id,
				kind: 'leaf',
				parent,
				rank: ranks[i],
				page,
				// Generic card fallback: cardType discriminates; cardData spread as fields.
				content: { ...cardData, $type: CARD_CONTENT, cardType: c.cardType },
				layout: {
					$type: GRID_CELL_LAYOUT,
					x: c.x,
					y: c.y,
					w: c.w,
					h: c.h,
					mobileX: c.mobileX,
					mobileY: c.mobileY,
					mobileW: c.mobileW,
					mobileH: c.mobileH,
					...(c.rotation ? { rotation: c.rotation } : {})
				},
				version: 1
			};
			if (c.color) node.style = { tokens: { color: c.color } };
			nodes.push(node);
		});
	}

	return nodes;
}

const byRank = (a: Node, b: Node) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0);

/**
 * Inverse of `buildGraph`: node graph -> v1-shaped { sections, cards } so v1's existing render and
 * editor keep working while storage moves to nodes. Containers -> sections (rank order -> index),
 * leaves -> cards (layout -> coords, style.color -> color, parent -> sectionId).
 */
export function nodesToItems(nodes: Node[]): { sections: SectionRecord[]; cards: Item[] } {
	const num = (v: unknown) => (typeof v === 'number' ? v : 0);

	const sections: SectionRecord[] = nodes
		.filter((n) => n.kind === 'container')
		.sort(byRank)
		.map((c, i) => {
			const sectionData = { ...c.content } as Record<string, unknown>;
			const containerType = sectionData.containerType as string | undefined;
			delete sectionData.$type;
			delete sectionData.containerType;
			return {
				id: c.id,
				sectionType: containerType ?? 'grid',
				page: c.page,
				index: i,
				sectionData,
				version: c.version
			};
		});

	const cards: Item[] = nodes
		.filter((n) => n.kind === 'leaf')
		.sort(byRank)
		.map((n) => {
			const cardData = { ...n.content } as Record<string, unknown>;
			const cardType = cardData.cardType as string | undefined;
			delete cardData.$type;
			delete cardData.cardType;
			const l = (n.layout ?? {}) as Record<string, unknown>;
			const card: Item = {
				id: n.id,
				cardType: cardType ?? 'text',
				cardData,
				x: num(l.x),
				y: num(l.y),
				w: num(l.w),
				h: num(l.h),
				mobileX: num(l.mobileX),
				mobileY: num(l.mobileY),
				mobileW: num(l.mobileW),
				mobileH: num(l.mobileH),
				sectionId: n.parent ?? undefined,
				page: n.page,
				version: n.version
			};
			if (typeof l.rotation === 'number') card.rotation = l.rotation;
			const color = n.style?.tokens?.color;
			if (color) card.color = color;
			return card;
		});

	return { sections, cards };
}

export function recordToNode(rkey: string, rec: NodeRecord): Node {
	const node: Node = {
		id: rkey,
		kind: rec.kind,
		parent: rec.parent ?? null,
		rank: rec.rank,
		page: rec.page,
		content: rec.content ?? { $type: 'app.blento.defs#card' },
		version: rec.version ?? 1
	};
	if (rec.source !== undefined) node.source = rec.source;
	if (rec.layout !== undefined) node.layout = rec.layout;
	if (rec.style !== undefined) node.style = rec.style;
	return node;
}
