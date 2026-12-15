import type { PostData } from '@atmo-dev/kit';

export type ReadPost = (post: FitPost, trigger: HTMLElement) => void;

/**
 * A post as the fitted cards and the reader show it. Kit normalizes both Bluesky image formats
 * to one `images` embed, so the source kind is kept beside it: a gallery reads as a strip, a
 * classic image post as a mosaic.
 */
export type FitPost = PostData & {
	imageKind?: 'images' | 'gallery';
	/** A moderation label was found: media stays on Bluesky, where the viewer's settings apply. */
	sensitive?: boolean;
};

export interface FitTrack {
	key: string;
	href?: string;
	name: string;
	artist: string;
	art?: string;
	/** A MusicBrainz release to try for cover art when `art` is absent. */
	release?: string;
	/** Milliseconds since the epoch; absent when the record has no usable time. */
	playedAt?: number;
}
