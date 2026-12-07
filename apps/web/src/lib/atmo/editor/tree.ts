/**
 * The Bento editor's document: `page.atmo.site` plus its `page.atmo.page` records, exactly as
 * they are stored (docs/phase-2.md, "The editor's four modes").
 *
 * The grid editor and the card settings are the existing components, which work on the legacy
 * `Item` shape. So every card of an editable grid gets a working `Item` (`project`), and each
 * change to one is written into its node field by field (`sync`): the cell into
 * `placement#gridCell`, the colour into `style`, the caption into `label`, and the card's own
 * data through the same mapping `migrate()` uses. A node whose card was not touched is never
 * rewritten, and nothing outside the editable grids is ever touched, so unknown nodes and
 * sections go back to the repository as they came. Pure: no network, no clock.
 */
import { cardNode, pageKey, toColor, type Migration, type Todo } from '@blento/atmo-page';
import type { Item } from '#lib/types.ts';
import { isPlaced, toLeaf, type AnyNode, type ItemContext } from '../item.ts';
import type { Leaf } from '../types.ts';

type Data = Record<string, unknown>;

export const SITE = 'page.atmo.site';
export const PAGE = 'page.atmo.page';
/** The editor's grid: the legacy Bento grid, 8 columns in both arrangements, square rows. */
export const BENTO_COLUMNS = 8;

export interface StoredRecord {
	/** CID of the record in the repository; null when it is not stored yet. */
	cid: string | null;
	value: Data;
}

export interface PageDoc extends StoredRecord {
	rkey: string;
	/** The name `todo` entries use for this page: the legacy page key, or the record key. */
	key: string;
}

export interface EditorDoc {
	did: string;
	/** False: no `page.atmo.site/self` yet; the records come from `migrate()` or are new. */
	migrated: boolean;
	site: StoredRecord;
	/** The page being edited first. */
	pages: PageDoc[];
	/** What the write step still has to do (uploads, handles), by page key and node id. */
	todo: Todo[];
}

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const typeOf = (value: unknown) => obj(value).$type;

/** The records of a site that has neither `page.atmo` nor legacy records: a profile and a grid. */
export function emptyDoc(did: string): EditorDoc {
	const rkey = pageKey(did, 'blento.self');
	const site = `at://${did}/${SITE}/self`;
	return {
		did,
		migrated: false,
		site: {
			cid: null,
			value: {
				$type: SITE,
				home: `at://${did}/${PAGE}/${rkey}`,
				theme: {
					preset: 'classic-1',
					scheme: 'auto',
					accent: toColor('pink'),
					base: toColor('stone'),
					bodyFont: { generic: 'sans' },
					headingFont: { generic: 'sans' },
					cardRadius: 'xl',
					buttonRadius: 'xl',
					surface: 'flat',
					density: 'normal'
				}
			}
		},
		pages: [
			{
				rkey,
				key: 'blento.self',
				cid: null,
				value: { $type: PAGE, site, path: '/', preset: 'bento', sections: [profileNode('side')] }
			}
		],
		todo: []
	};
}

/** The records `migrate()` gives for a site without `page.atmo.site/self`; none is stored yet. */
export function docFromMigration(did: string, result: Migration): EditorDoc {
	return {
		did,
		migrated: false,
		site: { cid: null, value: result.site.value as unknown as Data },
		pages: result.pages.map((page) => ({
			rkey: page.uri.slice(page.uri.lastIndexOf('/') + 1),
			key: page.legacyPage,
			cid: null,
			value: page.value as unknown as Data
		})),
		todo: result.todo
	};
}

// ---------------------------------------------------------------------------------------------
// Grids

/** A grid this editor edits: 8/8 columns, square rows, every child in a cell of both arrangements. */
export function isBentoGrid(node: AnyNode): boolean {
	const layout = obj(node.layout);
	const children = Array.isArray(node.children) ? node.children : [];
	return (
		typeOf(layout) === 'page.atmo.layout#grid' &&
		!node.generatedChildren &&
		layout.rows === 'square' &&
		obj(layout.default).columns === BENTO_COLUMNS &&
		obj(layout.wide ?? layout.default).columns === BENTO_COLUMNS &&
		children.every(isPlaced)
	);
}

export const sectionsOf = (page: Data): AnyNode[] =>
	Array.isArray(page.sections) ? (page.sections as AnyNode[]) : [];

export const bentoGrids = (page: Data): AnyNode[] => sectionsOf(page).filter(isBentoGrid);

function everyId(nodes: AnyNode[], out = new Set<string>()): Set<string> {
	for (const node of nodes) {
		out.add(node.id);
		if (Array.isArray(node.children)) everyId(node.children, out);
	}
	return out;
}

/** Cards can only live in a grid: a page without one gets one after its last section. */
export function ensureGrid(page: Data): AnyNode {
	const existing = bentoGrids(page)[0];
	if (existing) return existing;
	const taken = everyId(sectionsOf(page));
	let id = 'grid';
	for (let n = 2; taken.has(id); n++) id = `grid-${n}`;
	const grid = {
		id,
		kind: 'container',
		preset: 'grid',
		layout: {
			$type: 'page.atmo.layout#grid',
			default: { columns: BENTO_COLUMNS },
			wide: { columns: BENTO_COLUMNS },
			rows: 'square'
		},
		children: []
	} as AnyNode;
	page.sections = [...sectionsOf(page), grid];
	return grid;
}

// ---------------------------------------------------------------------------------------------
// Nodes as working cards

export interface ProjectContext extends Omit<ItemContext, 'todo'> {
	/** True for a card type the editor has a component and settings for. */
	known: (cardType: string) => boolean;
}

export interface Projection {
	/** One working card per child of every editable grid; `sectionId` is the grid's node id. */
	items: Item[];
	/** Cards shown read-only: their content is never written, only their cell (or removal). */
	locked: Set<string>;
	/** How a locked card is drawn. */
	leaves: Map<string, Leaf>;
}

const tasksOf = (doc: EditorDoc, page: PageDoc) => doc.todo.filter((t) => t.page === page.key);

function cellOf(placement: Data, key: 'default' | 'wide') {
	const cell = obj(placement[key] ?? placement.default);
	const int = (value: unknown, fallback: number) =>
		typeof value === 'number' && Number.isInteger(value) ? value : fallback;
	return {
		x: int(cell.x, 0),
		y: int(cell.y, 0),
		width: int(cell.width, 2),
		height: int(cell.height, 2)
	};
}

export function project(doc: EditorDoc, page: PageDoc, ctx: ProjectContext): Projection {
	const out: Projection = { items: [], locked: new Set(), leaves: new Map() };
	const itemContext: ItemContext = { ...ctx, did: doc.did, todo: tasksOf(doc, page) };
	for (const grid of bentoGrids(page.value)) {
		for (const node of grid.children ?? []) {
			let leaf: Leaf | null = null;
			try {
				leaf = toLeaf(node, itemContext);
			} catch {
				// A node this renderer cannot read is shown as unsupported and kept as it is.
			}
			if (!leaf) {
				const placement = obj(node.placement);
				const wide = cellOf(placement, 'wide');
				const narrow = cellOf(placement, 'default');
				leaf = {
					type: 'leaf',
					id: node.id,
					item: {
						id: node.id,
						x: wide.x,
						y: wide.y,
						w: wide.width,
						h: wide.height,
						mobileX: narrow.x,
						mobileY: narrow.y,
						mobileW: narrow.width,
						mobileH: narrow.height,
						cardType: 'atmo',
						cardData: {}
					},
					body: { kind: 'fallback', title: 'Unsupported content' }
				};
			}
			const item = structuredClone(leaf.item);
			item.sectionId = grid.id;
			// The card's own ladder gives a latest-post card without a caption a default one; a
			// stored node without a label has none.
			if (item.cardType === 'latestPost' && item.cardData.label === undefined) {
				item.cardData.label = '';
			}
			out.items.push(item);
			if (
				leaf.body.kind !== 'card' ||
				!ctx.known(item.cardType) ||
				!isEditable(node, item, doc.did)
			) {
				out.locked.add(item.id);
				out.leaves.set(item.id, leaf);
			}
		}
	}
	return out;
}

/** Deep equality of stored values; key order and absent-or-undefined do not matter. */
export function sameValue(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;
	if (Array.isArray(a)) {
		const other = b as unknown[];
		return a.length === other.length && a.every((value, index) => sameValue(value, other[index]));
	}
	const left = a as Data;
	const right = b as Data;
	const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
	for (const key of keys) {
		if (left[key] === undefined && right[key] === undefined) continue;
		if (!sameValue(left[key], right[key])) return false;
	}
	return true;
}

const isPlain = (value: unknown): value is Data =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether everything in `part` is in `whole` with the same value; `whole` may hold more. */
function covers(whole: unknown, part: unknown): boolean {
	if (part === undefined) return true;
	if (isPlain(part)) {
		return isPlain(whole) && Object.keys(part).every((key) => covers(whole[key], part[key]));
	}
	if (Array.isArray(part)) {
		return (
			Array.isArray(whole) &&
			whole.length === part.length &&
			part.every((value, index) => covers(whole[index], value))
		);
	}
	return whole === part;
}

/**
 * Whether the editor understands this node well enough to edit it: its working card, mapped back,
 * gives nothing the node does not already hold. The node may hold more (an aspect ratio, a
 * description, fields of a later version); edits are written as differences, so that stays.
 * Anything else (a content type this editor does not know, shown through its fallback; a card
 * whose mapping would change it) is shown read-only: it can be moved and removed, not edited.
 */
export function isEditable(node: AnyNode, item: Item, did: string): boolean {
	const mapped = cardNode(item, { did }).node as unknown as AnyNode | null;
	if (!mapped) return false;
	const kind = (value: AnyNode) =>
		value.kind ?? (Array.isArray(value.children) ? 'container' : 'leaf');
	if (kind(node) !== kind(mapped)) return false;
	for (const key of CONTENT_KEYS) {
		// `preset` is an editor hint, `kind` was compared above.
		if (key === 'kind' || key === 'preset') continue;
		// Something the node has and the card would not produce at all: not this card's node.
		if (node[key] !== undefined && mapped[key] === undefined) return false;
		if (!covers(node[key], mapped[key])) return false;
	}
	const style = obj(node.style);
	const next = obj(mapped.style);
	return (
		covers(node.label, mapped.label) &&
		TEXT_STYLE_KEYS.every((key) => covers(style[key], next[key]))
	);
}

/** What `sync` compares against: each card as it was when it was last written into the tree. */
export type Baseline = Map<string, string>;

const snapshot = (item: Item) => JSON.stringify(item);

export function baselineOf(items: Item[]): Baseline {
	return new Map(items.map((item) => [item.id, snapshot(item)]));
}

const CELL_MAX = { x: 47, y: 10000, width: 48, height: 1000 };
const clampInt = (value: unknown, min: number, max: number) =>
	Math.min(Math.max(Number.isFinite(value) ? Math.round(value as number) : min, min), max);
const cell = (x: unknown, y: unknown, width: unknown, height: unknown) => ({
	x: clampInt(x, 0, CELL_MAX.x),
	y: clampInt(y, 0, CELL_MAX.y),
	width: clampInt(width, 1, CELL_MAX.width),
	height: clampInt(height, 1, CELL_MAX.height)
});

const CELL_KEYS = ['x', 'y', 'w', 'h', 'mobileX', 'mobileY', 'mobileW', 'mobileH'] as const;

function writeCell(node: AnyNode, item: Item): void {
	node.placement = {
		...obj(node.placement),
		$type: 'page.atmo.placement#gridCell',
		default: cell(item.mobileX, item.mobileY, item.mobileW, item.mobileH),
		wide: cell(item.x, item.y, item.w, item.h)
	};
}

function setStyle(node: AnyNode, change: (style: Data) => void): void {
	const style = { ...obj(node.style) };
	change(style);
	if (Object.keys(style).length) node.style = style;
	else delete node.style;
}

/** The card colour as `style.surface` and `style.color`, as `migrate()` stores it. */
function writeColor(node: AnyNode, color: string | undefined): void {
	setStyle(node, (style) => {
		if (color === 'base' || color === 'transparent' || color === 'accent') {
			style.surface = color;
			delete style.color;
			return;
		}
		const value = toColor(color);
		// A colour this editor cannot name (the projection's `custom`) stays as stored.
		if (!value && color) return;
		delete style.surface;
		delete style.color;
		if (value) {
			style.surface = 'accent';
			style.color = value;
		}
	});
}

/** The parts of a node that a card's own data decides. */
const CONTENT_KEYS = [
	'kind',
	'preset',
	'content',
	'presentation',
	'fallback',
	'inputs',
	'generatedChildren',
	'children',
	'layout'
] as const;
/** Style keys a card's data decides; `surface`, `color` and `rotation` are the card's look. */
const TEXT_STYLE_KEYS = ['align', 'verticalAlign', 'textSize'] as const;

const isBlob = (value: unknown) => isPlain(value) && value.$type === 'blob';

/**
 * Writes into `target` what changed between two mappings of the same card, and nothing else:
 * a changed field is set, a removed one deleted, and an object both mappings have (the same
 * `$type`) is entered, so fields of the node that the card does not know stay where they are.
 */
function patch(target: Data, before: Data, after: Data, keys: Iterable<string>): void {
	for (const key of keys) {
		const from = before[key];
		const to = after[key];
		if (sameValue(from, to)) continue;
		const inside = target[key];
		if (isPlain(from) && isPlain(to) && isPlain(inside) && from.$type === to.$type && !isBlob(to)) {
			patch(inside, from, to, new Set([...Object.keys(from), ...Object.keys(to)]));
			continue;
		}
		if (to === undefined) delete target[key];
		else target[key] = to;
		// Another image: the stored aspect ratio described the old one.
		if (key === 'image' && isBlob(to) && after.aspectRatio === undefined) delete target.aspectRatio;
	}
}

/** A change to a card's data, written into its node as the difference between the two mappings. */
function writeContent(node: AnyNode, before: AnyNode, after: AnyNode): void {
	patch(node, before, after, [...CONTENT_KEYS, 'label']);
	const from = obj(before.style);
	const to = obj(after.style);
	setStyle(node, (style) => patch(style, from, to, TEXT_STYLE_KEYS));
}

const contentOf = (item: Item) => {
	const { label: _label, ...data } = obj(item.cardData);
	return JSON.stringify([item.cardType, data]);
};
const labelOf = (item: Item) => obj(item.cardData).label;

export interface SyncResult {
	/**
	 * Cards the tree cannot hold as they are (an image card without its image, a map without
	 * coordinates). A new one is not in the tree; an existing one keeps its stored content. The
	 * save uploads pending files first and syncs again; what is still listed then is left out.
	 */
	drafts: { id: string; cardType: string; message: string }[];
}

/**
 * Writes the working cards into the page's tree. Only what differs from `base` is written; `base`
 * is updated to what the tree now holds.
 */
export function sync(
	doc: EditorDoc,
	page: PageDoc,
	items: Item[],
	base: Baseline,
	locked: ReadonlySet<string>
): SyncResult {
	const result: SyncResult = { drafts: [] };
	const byId = new Map(items.map((item) => [item.id, item]));
	const grids = bentoGrids(page.value);
	const drop = (id: string) => {
		doc.todo = doc.todo.filter((task) => !(task.page === page.key && task.node === id));
	};

	// Removed cards.
	for (const grid of grids) {
		const children = grid.children ?? [];
		const kept = children.filter(
			(node) => byId.has(node.id) && byId.get(node.id)!.sectionId === grid.id
		);
		if (kept.length !== children.length) {
			for (const node of children) if (!kept.includes(node)) drop(node.id);
			grid.children = kept;
		}
	}
	for (const id of [...base.keys()]) if (!byId.has(id)) base.delete(id);

	for (const item of items) {
		const grid = grids.find((node) => node.id === item.sectionId);
		if (!grid) continue;
		const node = (grid.children ?? []).find((child) => child.id === item.id);
		const before = base.has(item.id) ? (JSON.parse(base.get(item.id)!) as Item) : undefined;
		const map = () => {
			const mapped = cardNode(item, { did: doc.did, page: page.key });
			if (!mapped.node) {
				result.drafts.push({
					id: item.id,
					cardType: item.cardType,
					message: mapped.notes.at(-1)?.message ?? `no page.atmo form for ${item.cardType}`
				});
			}
			return mapped;
		};

		if (!node) {
			// A new card: the whole node comes from the mapping.
			const mapped = map();
			if (!mapped.node) continue;
			grid.children = [...(grid.children ?? []), mapped.node as unknown as AnyNode];
			drop(item.id);
			doc.todo.push(...mapped.todo);
			base.set(item.id, snapshot(item));
			continue;
		}

		if (!before || CELL_KEYS.some((key) => before[key] !== item[key])) writeCell(node, item);
		if (locked.has(item.id)) {
			base.set(item.id, snapshot(item));
			continue;
		}
		if (before && before.color !== item.color) writeColor(node, item.color);
		const changed =
			!before || contentOf(before) !== contentOf(item) || labelOf(before) !== labelOf(item);
		if (changed) {
			const mapped = map();
			const was = before
				? (cardNode(before, { did: doc.did, page: page.key }).node as unknown as AnyNode | null)
				: null;
			// Kept as stored until the card can be mapped; `base` keeps the old content so the next
			// sync tries again.
			if (!mapped.node || !was) {
				if (before) {
					base.set(
						item.id,
						snapshot({ ...item, cardType: before.cardType, cardData: before.cardData })
					);
				}
				continue;
			}
			writeContent(node, was, mapped.node as unknown as AnyNode);
			drop(item.id);
			doc.todo.push(...mapped.todo);
		}
		base.set(item.id, snapshot(item));
	}
	return result;
}

// ---------------------------------------------------------------------------------------------
// Site identity, theme and the profile section

export interface SiteSettings {
	name?: string;
	/** Undefined: the Bluesky description is shown. An empty string: none. */
	description?: string;
	/** The stored icon blob. */
	icon?: unknown;
	/** Palette names; undefined for a colour without one. */
	accent?: string;
	base?: string;
	profile: 'side' | 'top' | 'hidden';
	/** `site.canonicalUrl`: the author's chosen address (a free subdomain, a custom domain). */
	url?: string;
}

function profileNode(position: 'side' | 'top'): AnyNode {
	return {
		id: 'profile',
		kind: 'leaf',
		preset: 'profile',
		content: { $type: 'page.atmo.content#profile' },
		presentation: { $type: 'page.atmo.presentation#profile', position }
	} as AnyNode;
}

const hiddenProfiles = new WeakMap<PageDoc, AnyNode>();
const isProfile = (node: AnyNode) => typeOf(node.content) === 'page.atmo.content#profile';
const str = (value: unknown) => (typeof value === 'string' ? value : undefined);

export function readSettings(doc: EditorDoc, page: PageDoc): SiteSettings {
	const site = doc.site.value;
	const theme = { ...obj(site.theme), ...obj(page.value.theme) };
	const profile = sectionsOf(page.value).find(isProfile);
	const icon = obj(obj(site.icon).image);
	return {
		name: str(site.name),
		description: str(site.description),
		icon: icon.$type === 'blob' ? icon : undefined,
		accent: str(obj(theme.accent).name),
		base: str(obj(theme.base).name),
		profile: !profile ? 'hidden' : obj(profile.presentation).position === 'side' ? 'side' : 'top',
		url: str(site.canonicalUrl)
	};
}

/** Writes the settings that differ from `before` into the site record and the page's tree. */
export function writeSettings(
	doc: EditorDoc,
	page: PageDoc,
	next: SiteSettings,
	before: SiteSettings
): void {
	const site = doc.site.value;
	const set = (key: string, value: unknown) => {
		if (value === undefined) delete site[key];
		else site[key] = value;
	};
	if (next.name !== before.name) set('name', next.name?.trim() ? next.name : undefined);
	if (next.description !== before.description) set('description', next.description);
	// Without a trailing slash, as the lexicon asks; absent means the host's own address.
	if (next.url !== before.url) set('canonicalUrl', next.url?.replace(/\/+$/, '') || undefined);
	if (JSON.stringify(next.icon) !== JSON.stringify(before.icon)) {
		const blob = obj(next.icon);
		set('icon', blob.$type === 'blob' ? { ...obj(site.icon), image: blob } : undefined);
	}
	for (const role of ['accent', 'base'] as const) {
		const color = toColor(next[role]);
		if (next[role] === before[role] || !color) continue;
		// A page's own theme wins over the site's, so the change goes where the colour came from.
		const own = obj(page.value.theme);
		if (own[role] !== undefined) page.value.theme = { ...own, [role]: color };
		else site.theme = { ...obj(site.theme), [role]: color };
	}
	if (next.profile !== before.profile) {
		const sections = sectionsOf(page.value);
		const existing = sections.find(isProfile);
		if (next.profile === 'hidden') {
			if (existing) hiddenProfiles.set(page, existing);
			page.value.sections = sections.filter((node) => !isProfile(node));
		} else if (existing) {
			existing.presentation = {
				...obj(existing.presentation),
				$type: 'page.atmo.presentation#profile',
				position: next.profile
			};
		} else {
			// Shown again in this session: the node that was hidden, with everything it carried.
			const node = hiddenProfiles.get(page) ?? profileNode(next.profile);
			node.presentation = {
				...obj(node.presentation),
				$type: 'page.atmo.presentation#profile',
				position: next.profile
			};
			const taken = everyId(sections);
			for (let n = 2; taken.has(node.id); n++) node.id = `profile-${n}`;
			page.value.sections = [node, ...sections];
		}
	}
}
