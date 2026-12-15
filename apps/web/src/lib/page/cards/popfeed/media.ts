/**
 * Catalog facts for a reviewed film or show, as `tools.atmo.api.getMediaBatch` answers them.
 * Pure: the keys a page may ask for and what of an answer is kept. The request itself is the
 * server's (`#lib/atmo/media.server.ts`); a browser never asks.
 */
export type MediaType = 'movie' | 'tv_show';
export interface Artwork {
	url: string;
	width?: number;
	height?: number;
}
export interface Media {
	creativeWorkType: MediaType;
	tmdbId: number;
	title: string;
	genres: string[];
	year?: number;
	runtime?: number;
	poster?: Artwork;
	backdrop?: Artwork;
	logo?: Artwork;
}

/** What a page holds under `tmdbMedia`: the answers by key (`movie:129`). */
export type MediaMap = Record<string, Media>;
/** One batch: the contract's limit, and the bound of what a page resolves. */
export const MEDIA_LIMIT = 10;

const obj = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

/**
 * The key of a review record's work: only a film or show (`creativeWorkType`) with a TMDB id
 * that is a positive safe integer written plainly. Titles, other ids and guesses never count.
 */
export function mediaKey(value: unknown): string | undefined {
	const record = obj(value);
	const type = record.creativeWorkType;
	if (type !== 'movie' && type !== 'tv_show') return undefined;
	const id = obj(record.identifiers).tmdbId;
	const text = typeof id === 'number' ? String(id) : id;
	if (typeof text !== 'string' || !/^[1-9]\d{0,15}$/.test(text)) return undefined;
	return Number.isSafeInteger(Number(text)) ? `${type}:${text}` : undefined;
}

/** The first distinct keys of a list of review records, in order, at most `limit`. */
export function mediaKeys(reviews: unknown, limit = MEDIA_LIMIT): string[] {
	const keys = new Set<string>();
	for (const review of Array.isArray(reviews) ? reviews : []) {
		const key = mediaKey(obj(review).value);
		if (key) keys.add(key);
		if (keys.size >= limit) break;
	}
	return [...keys];
}

/** Artwork only from TMDB's image server, over HTTPS, with sane dimensions. */
function artwork(value: unknown): Artwork | undefined {
	const { url, width, height } = obj(value);
	if (typeof url !== 'string' || url.length > 300) return undefined;
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return undefined;
	}
	if (parsed.protocol !== 'https:' || parsed.hostname !== 'image.tmdb.org') return undefined;
	const size = (n: unknown) =>
		typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 20000 ? n : undefined;
	const w = size(width);
	const h = size(height);
	return { url: parsed.href, ...(w && h ? { width: w, height: h } : {}) };
}

const int = (value: unknown, min: number, max: number) =>
	typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
		? value
		: undefined;

/**
 * The answers of a batch that were asked for (`keys`) and are well formed, by key. Anything else
 * in the body is dropped, errors included: a title without an answer shows its record.
 */
export function readMediaBatch(body: unknown, keys: readonly string[]): MediaMap {
	const wanted = new Set(keys);
	const out: MediaMap = {};
	const items = obj(body).items;
	for (const entry of Array.isArray(items) ? items.slice(0, MEDIA_LIMIT) : []) {
		const item = obj(entry);
		const type = item.creativeWorkType;
		const id = int(item.tmdbId, 1, Number.MAX_SAFE_INTEGER);
		if ((type !== 'movie' && type !== 'tv_show') || !id) continue;
		const key = `${type}:${id}`;
		if (!wanted.has(key) || typeof item.title !== 'string' || !item.title.trim()) continue;
		const year = int(item.year, 1870, 2200);
		const runtime = int(item.runtime, 1, 6000);
		const poster = artwork(item.poster);
		const backdrop = artwork(item.backdrop);
		const logo = artwork(item.logo);
		out[key] = {
			creativeWorkType: type,
			tmdbId: id,
			title: item.title.trim().slice(0, 300),
			genres: (Array.isArray(item.genres) ? item.genres : [])
				.filter((genre): genre is string => typeof genre === 'string' && !!genre.trim())
				.slice(0, 8)
				.map((genre) => genre.trim().slice(0, 60)),
			...(year ? { year } : {}),
			...(runtime ? { runtime } : {}),
			...(poster ? { poster } : {}),
			...(backdrop ? { backdrop } : {}),
			...(logo ? { logo } : {})
		};
	}
	return out;
}

/** The title's page on TMDB, for the reader's "Info from TMDB". */
export const tmdbHref = (media: Pick<Media, 'creativeWorkType' | 'tmdbId'>) =>
	`https://www.themoviedb.org/${media.creativeWorkType === 'movie' ? 'movie' : 'tv'}/${media.tmdbId}`;
