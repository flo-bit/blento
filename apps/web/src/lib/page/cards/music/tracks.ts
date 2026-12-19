/**
 * Plays from teal.fm, Rocksky and ListenBrainz as one track shape. Pure. A record's time is
 * taken only when it reads as a real moment; nothing here knows what is playing except
 * `playingNow`, which is an inference for teal.fm alone.
 */
import { safeSrc } from '../../safe.ts';
import type { FitTrack } from '../fit/types.ts';

const MINUTE = 60_000;
/** How long after a teal.fm play started the card may say "Playing now". */
export const PLAYING_WINDOW = 5 * MINUTE;

const obj = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** A play's time in milliseconds: an ISO date, or whole epoch seconds (as teal.fm clients write). */
export function playTime(value: unknown): number | undefined {
	const text = typeof value === 'number' ? String(value) : str(value);
	const at = /^\d{9,11}$/.test(text)
		? Number(text) * 1000
		: /^\d{4}-\d\d-\d\dT/.test(text)
			? Date.parse(text)
			: NaN;
	return Number.isFinite(at) ? at : undefined;
}

/** The front cover of a MusicBrainz release: its id, bare or as teal.fm's `mbid:<id>`. */
const cover = (release: unknown) => {
	const id = str(release).replace(/^mbid:/, '');
	return /^[0-9a-f-]{36}$/i.test(id)
		? `https://coverartarchive.org/release/${id}/front-250`
		: undefined;
};
const link = (value: unknown) => {
	const src = safeSrc(value);
	return src && /^https?:/.test(src) ? src : undefined;
};

/** `fm.teal.feed.play` records, and the older `fm.teal.alpha.feed.play` (`originUrl`). */
export function tealTracks(records: unknown): FitTrack[] {
	return (Array.isArray(records) ? records : []).flatMap((record, index) => {
		const value = obj(obj(record).value);
		const name = str(value.trackName);
		if (!name) return [];
		const artists = Array.isArray(value.artists) ? value.artists : [];
		return [
			{
				key: str(obj(record).uri) || `teal-${index}`,
				name,
				artist: artists
					.map((artist) => str(obj(artist).artistName))
					.filter(Boolean)
					.join(', '),
				art: cover(value.releaseMbid ?? value.releaseMbId),
				href: link(value.originUri ?? value.originUrl),
				playedAt: playTime(value.playedTime)
			}
		];
	});
}

/** `app.rocksky.scrobble` records. */
export function rockskyTracks(records: unknown): FitTrack[] {
	return (Array.isArray(records) ? records : []).flatMap((record, index) => {
		const value = obj(obj(record).value);
		const name = str(value.title);
		if (!name) return [];
		const artists = Array.isArray(value.artists) ? value.artists : [];
		return [
			{
				key: str(obj(record).uri) || `rocksky-${index}`,
				name,
				artist:
					artists
						.map((artist) => str(obj(artist).name) || str(obj(artist).artist))
						.filter(Boolean)
						.join(', ') || str(value.artist),
				art: link(value.albumArtUrl),
				href: link(value.spotifyLink),
				playedAt: playTime(value.createdAt)
			}
		];
	});
}

/** ListenBrainz listens, in the shape the loaders give them. */
export function listenTracks(listens: unknown): FitTrack[] {
	return (Array.isArray(listens) ? listens : []).flatMap((listen, index) => {
		const entry = obj(listen);
		const meta = obj(entry.track_metadata);
		const name = str(meta.track_name);
		if (!name) return [];
		const seconds = typeof entry.listened_at === 'number' ? entry.listened_at : 0;
		return [
			{
				key: `listen-${seconds}-${index}`,
				name,
				artist: str(meta.artist_name),
				art: cover(obj(meta.additional_info).release_mbid),
				playedAt: seconds > 0 ? seconds * 1000 : undefined
			}
		];
	});
}

/** Newest first; plays without a usable time keep their place at the end. */
export function newestFirst(tracks: FitTrack[]): FitTrack[] {
	return tracks
		.map((track, index) => ({ track, index }))
		.sort(
			(a, b) =>
				(b.track.playedAt ?? -Infinity) - (a.track.playedAt ?? -Infinity) || a.index - b.index
		)
		.map(({ track }) => track);
}

/**
 * Whether the newest play counts as playing at `now`: it started at or before `now` and less
 * than five minutes ago. `expiresIn` is how long that stays true. A play in the future, or one
 * without a time, never counts.
 */
export function playingNow(
	newest: FitTrack | undefined,
	now: number
): { live: boolean; expiresIn?: number } {
	const age = newest?.playedAt === undefined ? undefined : now - newest.playedAt;
	if (age === undefined || age < 0 || age >= PLAYING_WINDOW) return { live: false };
	return { live: true, expiresIn: PLAYING_WINDOW - age };
}
