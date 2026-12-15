/**
 * A `social.popfeed.feed.review` record (Popfeed, atmo.watch) as the review cards show it. Pure.
 * The author's words, rating and artwork come from the record; catalog facts are separate
 * (`media.ts`) and never replace them.
 */
import { hasModerationLabel } from '@atmo-dev/kit/social';
import { normalizeRating } from '@atmo-dev/kit/watch-data';
import type { BlobRef } from '@atmo-dev/kit/page';
import { safeSrc } from '../../safe.ts';
import { mediaKey } from './media.ts';

export interface Review {
	uri: string;
	/** `movie:129`, when the record names a film or show by its TMDB id. */
	key?: string;
	title: string;
	year?: string;
	/** 1 to 10 in half stars; 0 is a review without a rating, not a zero. */
	rating: number;
	text: string;
	spoilers: boolean;
	revisit: boolean;
	poster?: string;
	backdrop?: string;
	/** When it was watched, read or played (the record's `createdAt`). */
	at?: number;
	href: string;
}

type BlobUrl = (did: string, blob: BlobRef) => string | undefined;
const obj = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const isBlob = (value: unknown): value is BlobRef =>
	obj(value).$type === 'blob' && typeof obj(obj(value).ref).$link === 'string';

/** The record's own picture: its blob through the host, else its stored web address. */
function picture(did: string | undefined, blob: unknown, url: unknown, blobUrl: BlobUrl) {
	if (did && isBlob(blob)) {
		const src = safeSrc(blobUrl(did, blob));
		if (src) return src;
	}
	const src = safeSrc(url);
	return src && /^https?:/.test(src) ? src : undefined;
}

export function toReview(record: unknown, blobUrl: BlobUrl): Review | undefined {
	const { uri, value } = obj(record);
	if (typeof uri !== 'string' || !value || typeof value !== 'object') return undefined;
	// A record that labels itself is left out: there are no viewer preferences to apply here.
	if (hasModerationLabel(value)) return undefined;
	const data = obj(value);
	const did = /^at:\/\/(did:[^/]+)\//.exec(uri)?.[1];
	const title = str(data.title);
	const poster = picture(did, data.poster, data.posterUrl, blobUrl);
	if (!title && !poster) return undefined;
	const at = Date.parse(str(data.createdAt));
	const year = /^(\d{4})/.exec(str(data.releaseDate))?.[1];
	return {
		uri,
		key: mediaKey(data),
		title,
		year,
		rating: normalizeRating(data.rating),
		text: str(data.text),
		spoilers: data.containsSpoilers === true,
		revisit: data.isRevisit === true,
		poster,
		backdrop: picture(did, data.backdrop, data.backdropUrl, blobUrl),
		at: Number.isNaN(at) ? undefined : at,
		href: `https://popfeed.social/review/${uri}`
	};
}

/** The reviews of a record list, in order, each once. */
export function toReviews(records: unknown, blobUrl: BlobUrl): Review[] {
	const seen = new Set<string>();
	const out: Review[] = [];
	for (const record of Array.isArray(records) ? records : []) {
		const review = toReview(record, blobUrl);
		if (!review || seen.has(review.uri)) continue;
		seen.add(review.uri);
		out.push(review);
	}
	return out;
}

const day = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayYear = new Intl.DateTimeFormat('en-US', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC'
});
/** "12 Oct", by the record's own clock (UTC), so a page reads the same wherever it is drawn. */
export const reviewDay = (at: number | undefined, year = false) =>
	at === undefined ? '' : (year ? dayYear : day).format(at);
