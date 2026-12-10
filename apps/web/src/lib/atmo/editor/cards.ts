import { isCreatable } from '#lib/page/bridge/kinds.ts';

/**
 * Card types the `page.atmo` editor does not offer for new cards: the format has no card for
 * them. A site that still has one shows what `migrate()` makes of it (mostly a link card).
 */
export const NOT_OFFERED: ReadonlySet<string> = new Set([
	// Retired: kept as link cards (decision 48).
	'blueskyProfile',
	'kichRecipe',
	'kichRecipeCollection',
	'kichCookingLog',
	'listenbrainzTopAlbums',
	'listenbrainzTopArtists',
	'listenbrainzTopSongs',
	'npmxLikesLeaderboard',
	'producthunt',
	'baserow-form',
	'buttondown',
	'skyboard',
	'kickstarter',
	'derakkumaBests',
	'derakkumaCircle',
	'derakkumaProfile',
	'recentDerakkumaPlays',
	'updatedBlentos',
	// Removed (decisions 55 and 57).
	'roomy-chat',
	'secretImage',
	'lastfmProfile',
	'lastfmRecentTracks',
	'lastfmTopAlbums',
	'lastfmTopTracks',
	// A social icon link now (decision 56).
	'germDM',
	// A clock or a countdown now.
	'timer',
	// Web tiles whose records are not published yet: a placeholder URI is never written.
	'dino-game',
	'tetris'
]);

/** Offered in the add menu: a card type with a kind of its own (`kinds.ts`) the format has a card for. */
export const isOffered = (cardType: string): boolean =>
	!NOT_OFFERED.has(cardType) && isCreatable(cardType);
