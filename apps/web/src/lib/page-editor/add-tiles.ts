import { familyOf, type Element } from './registry.ts';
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

// Content is organized by what gets added. Keep service names in search and inside each picker.
const content = {
	Basics: ['split-default', 'link', 'text', 'image', 'button', 'section', 'social'],
	Media: ['gallery', 'video', 'music', 'app-bluesky', 'app-articles', 'app-events'],
	Social: ['friends', 'guestbook', 'status', 'vcard'],
	Widgets: ['mapLocation', 'clock', 'countdown', 'webtile'],
	Creative: ['draw', 'sticker', 'gif', 'fluid-text', 'atmochiPet', 'rpgActor'],
	Reading: ['sembleCollection', 'margin', 'recentPopfeedReviews'],
	Developer: ['github', 'npmxLikes', 'atprotocollections']
};
export const contentNames: Record<string, string> = {
	'app-bluesky': 'Posts',
	sembleCollection: 'Collections',
	margin: 'Highlights',
	recentPopfeedReviews: 'Reviews',
	npmxLikes: 'Package likes'
};

/** Project existing destination-eligible actions onto the fixed menu. */
export function groupTiles<T extends { key: string }>(tiles: readonly T[]) {
	const byKey = new Map(tiles.map((tile) => [tile.key, tile]));
	return Object.entries(content)
		.map(([name, keys]) => ({
			name,
			entries: keys.flatMap((key) => byKey.get(key) ?? [])
		}))
		.filter((group) => group.entries.length);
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
		if (element === detected || !element.family || ['social', 'video'].includes(element.family))
			return [];
		if (isSourceElement(element) || !/^https?:$/.test(url.protocol)) return [];
		const settings = element.type.create?.fromUrl?.(url);
		return settings ? [{ element, settings: settings as Record<string, unknown> }] : [];
	});
}
