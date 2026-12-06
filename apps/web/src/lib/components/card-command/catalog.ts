import type { CardDefinition } from '#lib/cards/types.ts';

// How the add-card dialog orders, groups and draws card types. Everything here is static: a
// preview is a small drawing, never the card itself, so opening the dialog loads nothing.

/**
 * Card types by how many sites use them, most used first (public-record snapshot, November 2026).
 * A type that is missing sorts last.
 */
const byUsage = [
	'link',
	'image',
	'text',
	'section',
	'bigsocial',
	'publicationList',
	'latestPost',
	'blueskyFeed',
	'githubProfile',
	'mapLocation',
	'fluid-text',
	'dino-game',
	'atprotocollections',
	'youtubeVideo',
	'gif',
	'clock',
	'tetris',
	'statusphere',
	'recentPopfeedReviews',
	'button',
	'rpgActor',
	'blueskyMedia',
	'spotify-list-embed',
	'draw',
	'friends',
	'lastfmRecentTracks',
	'guestbook',
	'blueskyPost',
	'recentTealFMPlays',
	'countdown',
	'vcard',
	'germDM',
	'upcomingEvents',
	'margin',
	'recentRockskyPlays',
	'sembleCollection',
	'latestLivestream',
	'rssFeed',
	'apple-music-embed',
	'bufoStatus',
	'lastfmProfile',
	'lastfmTopAlbums',
	'upcomingRsvps',
	'lastfmTopTracks',
	'npmxLikes',
	'event',
	'secretImage',
	'bandcamp-embed',
	'video',
	'grain-gallery',
	'soundcloud-embed',
	'listenbrainzNowPlaying',
	'listenbrainzRecentListens',
	'plyr-fm',
	'plyr-fm-collection',
	'githubContributors',
	'roomy-chat',
	'skyboard'
];

const rank = new Map(byUsage.map((type, index) => [type, index]));

export function usageRank(type: string): number {
	return rank.get(type) ?? byUsage.length;
}

/** The first group of the dialog: the most used types, which are not repeated further down. */
const POPULAR_COUNT = 12;

const MUSIC =
	/^(lastfm|listenbrainz|plyr-fm|recent(TealFM|Rocksky|Derakkuma)Plays$|derakkuma)|^(spotify-list|apple-music|soundcloud|bandcamp)-embed$/;

export type CardGroup = { name: string; cards: CardDefinition[] };

/** Popular first, then the cards' own groups; the small groups share one. */
export function groupCards(cards: readonly CardDefinition[]): CardGroup[] {
	const sorted = cards
		.filter((card) => card.groups?.length)
		.toSorted((a, b) => usageRank(a.type) - usageRank(b.type));

	const popular = sorted.slice(0, POPULAR_COUNT).filter((card) => rank.has(card.type));
	const taken = new Set(popular.map((card) => card.type));

	const groups = new Map<string, CardDefinition[]>([
		['Social', []],
		['Media', []],
		['Music', []],
		['More', []]
	]);
	for (const card of sorted) {
		if (taken.has(card.type)) continue;
		const own = card.groups?.[0];
		const name = MUSIC.test(card.type)
			? 'Music'
			: own === 'Social' || own === 'Media'
				? own
				: 'More';
		groups.get(name)?.push(card);
	}

	return [
		{ name: 'Popular', cards: popular },
		...[...groups].map(([name, list]) => ({ name, cards: list }))
	].filter((group) => group.cards.length > 0);
}

export type PreviewKind =
	| 'icon'
	| 'link'
	| 'image'
	| 'text'
	| 'heading'
	| 'social'
	| 'button'
	| 'map'
	| 'post'
	| 'feed'
	| 'rows'
	| 'tiles'
	| 'player'
	| 'video'
	| 'digits'
	| 'emoji'
	| 'dino'
	| 'tetris'
	| 'contributions'
	| 'avatars'
	| 'fluid'
	| 'drawing'
	| 'bubbles'
	| 'event'
	| 'gif'
	| 'secret'
	| 'form'
	| 'contact'
	| 'pills'
	| 'profile';

export type Preview = {
	kind: PreviewKind;
	/** A brand colour, where the card is tied to one service. */
	color?: string;
	text?: string;
	/** `rows` and `tiles`: round thumbnails (people) instead of square ones (covers). */
	round?: boolean;
};

const SPOTIFY = '#1ed760';
const LASTFM = '#d51007';
const LISTENBRAINZ = '#eb743b';
const YOUTUBE = '#ff0000';

const previews: Record<string, Preview> = {
	link: { kind: 'link' },
	image: { kind: 'image' },
	text: { kind: 'text' },
	section: { kind: 'heading' },
	bigsocial: { kind: 'social' },
	button: { kind: 'button' },
	mapLocation: { kind: 'map' },

	latestPost: { kind: 'post' },
	blueskyPost: { kind: 'post' },
	blueskyFeed: { kind: 'feed' },
	blueskyMedia: { kind: 'video', color: '#0a7aff' },
	friends: { kind: 'avatars' },
	guestbook: { kind: 'bubbles' },
	'roomy-chat': { kind: 'bubbles' },
	germDM: { kind: 'bubbles', color: '#22f137' },
	atprotocollections: { kind: 'pills' },
	statusphere: { kind: 'emoji', text: '😄' },
	bufoStatus: { kind: 'emoji', text: '🐸' },
	githubProfile: { kind: 'contributions' },
	githubContributors: { kind: 'avatars' },
	vcard: { kind: 'contact' },
	rpgActor: { kind: 'profile' },
	lastfmProfile: { kind: 'profile', color: LASTFM },
	event: { kind: 'event' },
	upcomingEvents: { kind: 'event' },
	upcomingRsvps: { kind: 'event' },
	buttondown: { kind: 'form' },
	'baserow-form': { kind: 'form' },

	publicationList: { kind: 'rows' },
	rssFeed: { kind: 'rows' },
	margin: { kind: 'rows' },
	sembleCollection: { kind: 'rows' },
	skyboard: { kind: 'rows' },
	kichRecipeCollection: { kind: 'rows' },
	kichCookingLog: { kind: 'rows' },
	npmxLikes: { kind: 'rows' },

	youtubeVideo: { kind: 'video', color: YOUTUBE },
	video: { kind: 'video' },
	latestLivestream: { kind: 'video', text: 'LIVE' },
	gif: { kind: 'gif' },
	secretImage: { kind: 'secret' },
	'grain-gallery': { kind: 'tiles' },
	recentPopfeedReviews: { kind: 'tiles' },
	kichRecipe: { kind: 'image' },

	'spotify-list-embed': { kind: 'player', color: SPOTIFY },
	'apple-music-embed': { kind: 'player', color: '#fa243c' },
	'soundcloud-embed': { kind: 'player', color: '#ff5500' },
	'bandcamp-embed': { kind: 'player', color: '#1da0c3' },
	'plyr-fm': { kind: 'player' },
	'plyr-fm-collection': { kind: 'rows' },
	lastfmRecentTracks: { kind: 'rows', color: LASTFM },
	lastfmTopTracks: { kind: 'rows', color: LASTFM },
	lastfmTopAlbums: { kind: 'tiles', color: LASTFM },
	listenbrainzRecentListens: { kind: 'rows', color: LISTENBRAINZ },
	listenbrainzTopSongs: { kind: 'rows', color: LISTENBRAINZ },
	listenbrainzTopArtists: { kind: 'rows', color: LISTENBRAINZ, round: true },
	listenbrainzTopAlbums: { kind: 'tiles', color: LISTENBRAINZ },
	listenbrainzNowPlaying: { kind: 'player', color: LISTENBRAINZ },
	recentTealFMPlays: { kind: 'rows', color: '#14b8a6' },
	recentRockskyPlays: { kind: 'rows', color: '#ff2876' },
	recentDerakkumaPlays: { kind: 'rows' },
	derakkumaBests: { kind: 'tiles' },
	derakkumaProfile: { kind: 'profile' },

	clock: { kind: 'digits', text: '10:24' },
	countdown: { kind: 'digits', text: '12 : 04 : 36' },
	'fluid-text': { kind: 'fluid' },
	draw: { kind: 'drawing' },
	'dino-game': { kind: 'dino' },
	tetris: { kind: 'tetris' }
};

/** A type without a drawing of its own shows its icon. */
export function previewFor(type: string): Preview {
	return previews[type] ?? { kind: 'icon' };
}
