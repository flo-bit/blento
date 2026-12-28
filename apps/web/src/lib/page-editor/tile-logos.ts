// Brand marks for the chooser's app tiles. Kit's reviewed Atmosphere logos first, then the
// simple-icons marks the page already bundles. Services without a verified mark keep an icon.
import {
	atmoRsvp,
	bluesky,
	grain,
	margin,
	npmx,
	plyr,
	popfeed,
	semble,
	standardSite,
	streamplace,
	type Logo
} from '@atmo-dev/kit/logos';
import {
	siApplemusic,
	siBandcamp,
	siGiphy,
	siGithub,
	siRss,
	siSoundcloud,
	siSpotify,
	siYoutube,
	type SimpleIcon
} from 'simple-icons';

export type TileLogo =
	| { kind: 'kit'; logo: Logo; mono?: boolean; scale?: number }
	| { kind: 'simple'; icon: SimpleIcon; mono?: boolean };

/** By tile key: a card family, `app-<id>` or a card type. */
export const TILE_LOGOS: Record<string, TileLogo> = {
	'app-bluesky': { kind: 'kit', logo: bluesky },
	'app-grain': { kind: 'kit', logo: grain, mono: true, scale: 0.85 },
	'app-rss': { kind: 'simple', icon: siRss },
	'app-articles': { kind: 'kit', logo: standardSite, mono: true },
	'app-events': { kind: 'kit', logo: atmoRsvp },
	plyr: { kind: 'kit', logo: plyr, scale: 1.15 },
	latestLivestream: { kind: 'kit', logo: streamplace },
	'app-collections': { kind: 'kit', logo: semble },
	sembleCollection: { kind: 'kit', logo: semble },
	margin: { kind: 'kit', logo: margin },
	recentPopfeedReviews: { kind: 'kit', logo: popfeed },
	// A dark mark on a dark surface: draw it in the text colour.
	npmxLikes: { kind: 'kit', logo: npmx, mono: true },
	youtubeVideo: { kind: 'simple', icon: siYoutube },
	gif: { kind: 'simple', icon: siGiphy },
	'spotify-list-embed': { kind: 'simple', icon: siSpotify },
	'apple-music-embed': { kind: 'simple', icon: siApplemusic },
	'soundcloud-embed': { kind: 'simple', icon: siSoundcloud },
	'bandcamp-embed': { kind: 'simple', icon: siBandcamp },
	github: { kind: 'simple', icon: siGithub, mono: true }
};

/** The tile a card type's logo is filed under, for search rows of a single variant. */
export function logoOf(key: string, family?: string) {
	return TILE_LOGOS[key] ?? (family ? TILE_LOGOS[family] : undefined);
}
