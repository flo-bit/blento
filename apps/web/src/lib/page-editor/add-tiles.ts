// The Content tab of the Add menu: one tile per service, in ordered categories.
import { GROUPS, TILE_ORDER, familyOf, type Element, type Group } from './registry.ts';
import { isSourceElement } from './integrations.ts';

/** The fitting elements of each tile, in registry order. A tile with one member adds it at once. */
export function families(fitting: readonly Element[]) {
	const out = new Map<string, Element[]>();
	for (const entry of fitting) {
		const key = familyOf(entry);
		out.set(key, [...(out.get(key) ?? []), entry]);
	}
	return out;
}

const rank = (key: string) => {
	const at = TILE_ORDER.indexOf(key);
	return at < 0 ? TILE_ORDER.length : at;
};

/** Tiles by category in `GROUPS` order, each in `TILE_ORDER`. Empty categories are left out. */
export function groupTiles<T extends { key: string; group?: Group }>(tiles: readonly T[]) {
	return GROUPS.map((name) => ({
		name,
		entries: tiles.filter((tile) => tile.group === name).sort((a, b) => rank(a.key) - rank(b.key))
	})).filter((group) => group.entries.length);
}

/** Every word of the query starts a word of the text (“now play” finds “Now playing”). */
export function wordsMatch(text: string, query: string[]) {
	const hay = text.toLowerCase().split(/[^a-z0-9]+/);
	return query
		.flatMap((word) => word.toLowerCase().split(/[^a-z0-9]+/))
		.filter(Boolean)
		.every((word) => hay.some((part) => part.startsWith(word)));
}

/** Other cards with a family that read this address themselves, besides the detected one.
 * Social icons and links are offered separately. */
export function alsoReads(fitting: readonly Element[], href: string, detected?: Element) {
	let url: URL;
	try {
		url = new URL(href);
	} catch {
		return [];
	}
	return fitting.flatMap((element) => {
		if (element === detected || !element.family || element.family === 'social') return [];
		if (isSourceElement(element) || !/^https?:$/.test(url.protocol)) return [];
		const settings = element.type.create?.fromUrl?.(url);
		return settings ? [{ element, settings: settings as Record<string, unknown> }] : [];
	});
}
