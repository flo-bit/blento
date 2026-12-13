import { parseTilePointer, TILE_COLLECTION, type TilePointer } from '@atmo-dev/kit/tiles-data';
import { isPlaceholderTile } from '@blento/legacy-migrate';

export const tileStore = 'https://apps.atmo.tools';
export const tileUrl = ({ did, rkey }: TilePointer) => `${tileStore}/app/${did}/${rkey}`;

/** A stored tile is a native AT pointer. Never turn a malformed pin into a floating one. */
export function tilePointer(value: unknown) {
	const pointer = parseTilePointer(value);
	if (!pointer || isPlaceholderTile(pointer.uri)) return null;
	if (value && typeof value === 'object' && 'cid' in value && !pointer.cid) return null;
	return pointer;
}

/** Only the store's canonical app route (not arbitrary websites) or an exact AT URI. */
export function tileAddress(input: string) {
	const text = input.trim();
	if (text.startsWith('at://')) return tilePointer(text);
	const match = /^https:\/\/apps\.atmo\.tools\/app\/([^/?#]+)\/([^/?#]+)\/?(?:[?#].*)?$/.exec(text);
	if (!match) return null;
	try {
		const did = decodeURIComponent(match[1]);
		const key = decodeURIComponent(match[2]);
		return tilePointer(`at://${did}/${TILE_COLLECTION}/${key}`);
	} catch {
		return null;
	}
}
