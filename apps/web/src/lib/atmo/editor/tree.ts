/**
 * The Bento editor's document: `page.atmo.site` plus its `page.atmo.page` records, exactly as
 * they are stored (docs/phase-2.md, "The editor's four modes"). The editor writes into these
 * records directly: the cards of a grid are live views over their nodes (`document.svelte.ts`),
 * the site settings are written here. Nothing outside what is edited is ever touched, so unknown
 * nodes and sections go back to the repository as they came. Pure: no network, no clock.
 */
import { toColor } from '@atmo-dev/kit/page';
import { pageKey, type Migration, type Todo } from '@blento/legacy-migrate';
import { isPlaced, type AnyNode } from '#lib/page/bridge/item.ts';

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
	/**
	 * Pages deleted in this session. The save deletes their records last, after the site record and
	 * every other page no longer refer to them (`write/save.ts`).
	 */
	deleted?: { rkey: string; cid: string | null }[];
	/**
	 * Nothing is stored for this account, neither `page.atmo` nor legacy records: the editor asks
	 * once what the first page is (`startSite` in `pages.ts`).
	 */
	blank?: boolean;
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
		blank: true,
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

export function profileNode(position: 'side' | 'top'): AnyNode {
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
	// Colours are the site's: set from any page, for every page. A page's own theme (from an older
	// subpage) is kept as stored and still drawn by the renderer, but not edited here.
	const theme = obj(site.theme);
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
		site.theme = { ...obj(site.theme), [role]: color };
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
