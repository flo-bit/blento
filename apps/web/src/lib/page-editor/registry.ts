/**
 * The card registry of the v3 editor (spec §3.3): the kit's core pack (49 types, pure halves) with
 * Blento's rendering. The view of every type is Blento's existing card component through the
 * `Item` bridge (`Leaf.svelte`), as the published site draws it; it moves to the kit's views with
 * the renderer track (R4c+, R5a).
 *
 * The element chooser follows `elements`: the core types that can be created, in the categories
 * of `GROUPS`, with icons and search words. Variants of one service share a `family` tile.
 */
import {
	coreCardTypes,
	type AnyPureCardType,
	type CoreCardType
} from '@atmo-dev/kit/page-editor/core';
import type { AnyCardType, CardMatch, CardRegistry, PageNode } from '@atmo-dev/kit/page';
import {
	AudioLines,
	Blocks,
	BookOpen,
	Bookmark,
	CalendarDays,
	Clock,
	Contact,
	Database,
	Disc3,
	Footprints,
	GitBranch,
	Heading,
	Heart,
	Highlighter,
	Hourglass,
	Image,
	ImagePlay,
	Images,
	Link,
	MapPin,
	MessageCircle,
	MousePointerClick,
	Music,
	Newspaper,
	PawPrint,
	Pencil,
	Play,
	Podcast,
	Radio,
	Rss,
	Share2,
	Smile,
	Star,
	StickyNote,
	Swords,
	Type,
	Users,
	Video,
	Waves,
	type IconNode
} from '@sketchyicons/svelte';

import { isSocialGroup, SOCIAL_PRESET } from '../page/social.ts';
import { bigSocialSettings } from './social.ts';
import { webTile } from './webtile.ts';
import { atmochiPet } from './atmochi.ts';
import { pinnedPost } from './pinned.ts';
import { forMyActivity, forMyWeek } from './for-my.ts';
import { configuredFeed } from '../page/feed.ts';
import { blocks, isBlock } from '../page/blocks.ts';
import { sections, type SectionKind } from '../page/sections.ts';

const SOCIAL_WORDS =
	'socials media profiles instagram youtube tiktok mastodon github germ bluesky twitter linkedin twitch threads facebook discord';

/** The categories of the chooser, in order. Basics has no heading. */
export const GROUPS = [
	'Basics',
	'Photos & video',
	'Music',
	'Social',
	'Writing & reading',
	'Developer',
	'Widgets',
	'Creative'
] as const;
export type Group = (typeof GROUPS)[number];
/** The chooser's former group names still find their cards. */
export const GROUP_WORDS: Record<Group, string> = {
	Basics: 'basic',
	'Photos & video': 'media photos videos',
	Music: 'media audio',
	Social: 'people',
	'Writing & reading': 'content',
	Developer: 'code social',
	Widgets: 'utilities tools',
	Creative: 'visual fun'
};

export interface Element {
	type: CoreCardType;
	name: string;
	icon: IconNode;
	group: Group;
	keywords: string;
	/** A shorter name for its tile in the chooser. */
	tile?: string;
	/** Variants of one service share a tile (plyr.fm song and playlist). Defaults to the card type. */
	family?: string;
	/** The variant's name inside its family's tile, and a short line about it. */
	variant?: string;
	about?: string;
	/** Omit to use each section's default. Only controls insertion, never rendering. */
	sections?: readonly SectionKind[];
	/** Use the card's creation dialog before inserting it (for example, a map's place). */
	needs?: 'create';
}

export function fits(kind: SectionKind, element?: Element): boolean {
	// A Canvas takes every card a Cards grid takes.
	if (kind === 'canvas') kind = 'grid';
	if (isBlock(kind)) return !!element && blocks[kind].accept.includes(element.type.cardType);
	const policy = sections[kind].cards;
	return policy !== 'none' && (element?.sections?.includes(kind) ?? policy === 'all');
}

type Spec = Omit<Element, 'type'> & { cardType: string };

/** The tile names of services with several variants. */
export const FAMILIES: Record<string, string> = {
	social: 'Social icons',
	plyr: 'plyr.fm',
	listenbrainz: 'ListenBrainz',
	github: 'GitHub',
	status: 'Status',
	formy: 'Sport'
};
/** Tile order inside each category: card families, `app-<id>` integrations and extras. */
export const TILE_ORDER = [
	'split-default',
	'link',
	'text',
	'image',
	'button',
	'section',
	'social',
	'video',
	'youtubeVideo',
	'gif',
	'app-grain',
	'latestLivestream',
	'spotify-list-embed',
	'apple-music-embed',
	'soundcloud-embed',
	'bandcamp-embed',
	'plyr',
	'listenbrainz',
	'recentTealFMPlays',
	'recentRockskyPlays',
	'app-bluesky',
	'friends',
	'guestbook',
	'app-events',
	'app-articles',
	'app-rss',
	'sembleCollection',
	'margin',
	'recentPopfeedReviews',
	'github',
	'npmxLikes',
	'atprotocollections',
	'clock',
	'countdown',
	'formy',
	'mapLocation',
	'vcard',
	'webtile',
	'draw',
	'sticker',
	'fluid-text',
	'status',
	'atmochiPet',
	'rpgActor'
];
export const familyOf = (entry: Element) => entry.family ?? entry.type.type;
/** The name of a tile: its family's, or the element's short name. */
export const tileName = (entry: Element, single = false) =>
	(!single && entry.family && FAMILIES[entry.family]) || entry.tile || entry.name;

const SPECS: Spec[] = [
	// Basics
	{
		cardType: 'link',
		sections: ['grid', 'links'],
		name: 'Link',
		icon: Link,
		group: 'Basics',
		keywords: 'url website bookmark tangled'
	},
	{
		cardType: 'text',
		sections: ['grid', 'links'],
		name: 'Text',
		icon: StickyNote,
		group: 'Basics',
		keywords: 'note paragraph words markdown'
	},
	{
		cardType: 'image',
		sections: ['grid', 'links'],
		name: 'Image',
		icon: Image,
		group: 'Basics',
		keywords: 'photo picture'
	},
	{
		cardType: 'button',
		sections: ['grid', 'links'],
		name: 'Button',
		icon: MousePointerClick,
		group: 'Basics',
		keywords: 'cta call to action link email mail phone contact'
	},
	{
		cardType: 'section',
		sections: ['grid', 'links'],
		name: 'Heading',
		icon: Heading,
		group: 'Basics',
		keywords: 'title section divider'
	},
	{
		cardType: 'bigsocial',
		sections: ['grid'],
		name: 'Big social icon',
		icon: Share2,
		group: 'Basics',
		family: 'social',
		variant: 'One large icon',
		about: 'A single profile, shown big',
		keywords: `single large ${SOCIAL_WORDS}`
	},
	// Photos & video
	{
		cardType: 'video',
		name: 'Video',
		icon: Video,
		group: 'Photos & video',
		keywords: 'movie clip mp4',
		needs: 'create'
	},
	{
		cardType: 'youtubeVideo',
		name: 'YouTube',
		icon: Play,
		group: 'Photos & video',
		keywords: 'video',
		needs: 'create'
	},
	{
		cardType: 'gif',
		name: 'GIF',
		icon: ImagePlay,
		group: 'Photos & video',
		keywords: 'giphy animation',
		needs: 'create'
	},
	{
		cardType: 'blueskyMedia',
		name: 'Bluesky media',
		icon: Images,
		group: 'Photos & video',
		keywords: 'photo video post',
		needs: 'create'
	},
	{
		cardType: 'grain-gallery',
		sections: ['grid', 'links'],
		name: 'Photo gallery',
		icon: Images,
		group: 'Photos & video',
		keywords: 'photos pictures album grain',
		needs: 'create'
	},
	{
		cardType: 'latestLivestream',
		name: 'Latest livestream',
		tile: 'Livestream',
		icon: Radio,
		group: 'Photos & video',
		keywords: 'latest stream live streamplace video'
	},
	// Music
	{
		cardType: 'spotify-list-embed',
		name: 'Spotify',
		icon: Music,
		group: 'Music',
		keywords: 'song album playlist podcast',
		needs: 'create'
	},
	{
		cardType: 'apple-music-embed',
		name: 'Apple Music',
		icon: Music,
		group: 'Music',
		keywords: 'song album playlist',
		needs: 'create'
	},
	{
		cardType: 'soundcloud-embed',
		name: 'SoundCloud',
		icon: Waves,
		group: 'Music',
		keywords: 'track song',
		needs: 'create'
	},
	{
		cardType: 'bandcamp-embed',
		name: 'Bandcamp',
		icon: Disc3,
		group: 'Music',
		keywords: 'album',
		needs: 'create'
	},
	{
		cardType: 'plyr-fm',
		name: 'plyr.fm song',
		icon: Podcast,
		group: 'Music',
		family: 'plyr',
		variant: 'Song',
		about: 'One track with a player',
		keywords: 'track audio',
		needs: 'create'
	},
	{
		cardType: 'plyr-fm-collection',
		name: 'plyr.fm playlist',
		icon: Podcast,
		group: 'Music',
		family: 'plyr',
		variant: 'Playlist',
		about: 'An album or playlist',
		keywords: 'album audio',
		needs: 'create'
	},
	{
		cardType: 'listenbrainzNowPlaying',
		name: 'ListenBrainz now playing',
		icon: AudioLines,
		group: 'Music',
		family: 'listenbrainz',
		variant: 'Now playing',
		about: 'What you’re listening to right now',
		keywords: 'listening current',
		needs: 'create'
	},
	{
		cardType: 'listenbrainzRecentListens',
		name: 'ListenBrainz listens',
		icon: AudioLines,
		group: 'Music',
		family: 'listenbrainz',
		variant: 'Recent listens',
		about: 'Your latest tracks',
		keywords: 'listening scrobbles',
		needs: 'create'
	},
	{
		cardType: 'recentTealFMPlays',
		name: 'teal.fm plays',
		tile: 'teal.fm',
		icon: AudioLines,
		group: 'Music',
		keywords: 'songs listening scrobbles recent plays teal'
	},
	{
		cardType: 'recentRockskyPlays',
		name: 'Rocksky plays',
		tile: 'Rocksky',
		icon: AudioLines,
		group: 'Music',
		keywords: 'songs listening scrobbles recent plays'
	},
	// Social
	{
		cardType: 'latestPost',
		name: 'Latest post',
		icon: MessageCircle,
		group: 'Social',
		keywords: 'bluesky newest'
	},
	{
		cardType: 'pinnedPost',
		name: 'Pinned post',
		icon: MessageCircle,
		group: 'Social',
		keywords: 'bluesky pinned pin my post'
	},
	{
		cardType: 'blueskyPost',
		name: 'Bluesky post',
		icon: MessageCircle,
		group: 'Social',
		keywords: 'skeet tweet',
		needs: 'create'
	},
	{
		cardType: 'blueskyFeed',
		name: 'Bluesky feed',
		icon: Rss,
		group: 'Social',
		keywords: 'posts timeline'
	},
	{
		cardType: 'friends',
		name: 'Friends',
		icon: Users,
		group: 'Social',
		keywords: 'people accounts avatars',
		needs: 'create'
	},
	{
		cardType: 'guestbook',
		name: 'Guestbook',
		icon: BookOpen,
		group: 'Social',
		keywords: 'comments visitors sign',
		needs: 'create'
	},
	{
		cardType: 'event',
		name: 'Event',
		icon: CalendarDays,
		group: 'Social',
		keywords: 'calendar rsvp meetup',
		needs: 'create'
	},
	{
		cardType: 'upcomingEvents',
		name: 'Upcoming events',
		icon: CalendarDays,
		group: 'Social',
		keywords: 'calendar rsvp meetup list'
	},
	{
		cardType: 'upcomingRsvps',
		name: 'My RSVPs',
		icon: CalendarDays,
		group: 'Social',
		keywords: 'events going attending rsvp rsvps calendar'
	},
	// Writing & reading
	{
		cardType: 'rssFeed',
		name: 'RSS feed',
		icon: Rss,
		group: 'Writing & reading',
		keywords: 'blog news articles atom'
	},
	{
		cardType: 'publicationList',
		name: 'Blog posts',
		icon: Newspaper,
		group: 'Writing & reading',
		keywords: 'articles writing publication'
	},
	{
		cardType: 'sembleCollection',
		name: 'Semble collection',
		tile: 'Semble',
		icon: Bookmark,
		group: 'Writing & reading',
		keywords: 'collection links bookmarks reading',
		needs: 'create'
	},
	{
		cardType: 'margin',
		name: 'Margin highlights',
		tile: 'Margin',
		icon: Highlighter,
		group: 'Writing & reading',
		keywords: 'highlights annotations bookmarks reading quotes'
	},
	{
		cardType: 'recentPopfeedReviews',
		name: 'Popfeed reviews',
		tile: 'Popfeed',
		icon: Star,
		group: 'Writing & reading',
		keywords: 'reviews movies books games ratings tv'
	},
	// Developer
	{
		cardType: 'githubProfile',
		name: 'GitHub profile',
		icon: GitBranch,
		group: 'Developer',
		family: 'github',
		variant: 'Profile',
		about: 'Your contribution graph',
		keywords: 'code repos developer',
		needs: 'create'
	},
	{
		cardType: 'githubContributors',
		name: 'GitHub contributors',
		icon: GitBranch,
		group: 'Developer',
		family: 'github',
		variant: 'Repository contributors',
		about: 'Everyone who worked on a repository',
		keywords: 'code repo repository developers people',
		needs: 'create'
	},
	{
		cardType: 'npmxLikes',
		name: 'npmx likes',
		tile: 'npmx',
		icon: Heart,
		group: 'Developer',
		keywords: 'likes npm packages javascript'
	},
	{
		cardType: 'atprotocollections',
		name: 'My Atmosphere',
		icon: Database,
		group: 'Developer',
		keywords: 'my records collections data apps account'
	},
	// Widgets
	{
		cardType: 'clock',
		sections: ['grid', 'links'],
		name: 'Clock',
		icon: Clock,
		group: 'Widgets',
		keywords: 'time timezone'
	},
	{
		cardType: 'countdown',
		sections: ['grid', 'links'],
		name: 'Countdown',
		icon: Hourglass,
		group: 'Widgets',
		keywords: 'date days until launch timer'
	},
	{
		cardType: 'mapLocation',
		name: 'Map',
		icon: MapPin,
		group: 'Widgets',
		keywords: 'location place city where',
		needs: 'create'
	},
	{
		cardType: 'vcard',
		sections: ['grid', 'links'],
		name: 'Contact card',
		icon: Contact,
		group: 'Widgets',
		keywords: 'vcard phone email address save'
	},
	{
		cardType: 'webtile',
		name: 'WebTile',
		icon: Blocks,
		group: 'Widgets',
		sections: ['grid', 'links'],
		keywords: 'web tile interactive mini app games widgets atmo apps'
	},
	// Creative
	{
		cardType: 'draw',
		name: 'Drawing',
		icon: Pencil,
		group: 'Creative',
		keywords: 'sketch doodle paint'
	},
	{
		cardType: 'fluid-text',
		name: 'Fluid text',
		icon: Type,
		group: 'Creative',
		keywords: 'big animated title effect',
		needs: 'create'
	},
	{
		cardType: 'statusphere',
		name: 'Status',
		icon: Smile,
		group: 'Creative',
		family: 'status',
		variant: 'Statusphere',
		about: 'Your current status emoji',
		keywords: 'status emoji mood'
	},
	{
		cardType: 'bufoStatus',
		name: 'Bufo status',
		icon: Smile,
		group: 'Creative',
		family: 'status',
		variant: 'Bufo',
		about: 'Your Bufo frog status',
		keywords: 'frog emoji mood'
	},
	{
		cardType: 'atmochiPet',
		name: 'Atmochi pet',
		tile: 'Atmochi',
		icon: PawPrint,
		group: 'Creative',
		keywords: 'pet tamagotchi creature sprite game'
	},
	{
		cardType: 'forMyActivity',
		name: 'Sport activity',
		icon: Footprints,
		group: 'Widgets',
		family: 'formy',
		variant: 'Activity',
		about: 'Your latest run, ride or swim',
		keywords: 'for-my sport run running ride cycling swim marathon race strava garmin kimbia'
	},
	{
		cardType: 'forMyWeek',
		name: 'Sport week',
		icon: Footprints,
		group: 'Widgets',
		family: 'formy',
		variant: 'Last 7 days',
		about: 'Your distance and time this week',
		keywords: 'for-my sport run running ride cycling swim training week totals strava kimbia'
	},
	{
		cardType: 'rpgActor',
		name: 'RPG character',
		icon: Swords,
		group: 'Creative',
		keywords: 'game sprite avatar'
	}
];

/** The type a new card of a legacy card type is (the creatable one of its kinds). */
const cardTypes = [...coreCardTypes, webTile, atmochiPet, pinnedPost, forMyActivity, forMyWeek];
const byType = new Map(
	cardTypes
		.filter((type) => type.create && type.type === type.cardType)
		.map((type) => [type.cardType, type])
);

/** A separate editor kind sharing the single icon's renderer, not its insertion policy. */
export const socialIcons: CoreCardType = {
	type: SOCIAL_PRESET,
	cardType: 'bigsocial',
	level: 'content',
	meta: { name: 'Social icons', icon: '' },
	size: { default: { width: 8, height: 4 }, wide: { default: { width: 4, height: 2 } } },
	match: isSocialGroup,
	read: () => ({}),
	write: () => ({ error: 'Edit the individual icons.' })
};

/** The elements the chooser offers, in its order. */
export const elements: Element[] = SPECS.flatMap(({ cardType, ...rest }) => {
	const type = byType.get(cardType);
	if (!type?.create) return [];
	const entries = [{ type, ...rest }];
	if (cardType === 'bigsocial')
		entries.push({
			...rest,
			type: socialIcons,
			sections: ['grid', 'links'],
			name: socialIcons.meta.name,
			variant: 'Row of icons',
			about: 'Several profiles together',
			keywords: `small list row links icons ${SOCIAL_WORDS}`
		});
	return entries;
});

export const familyMembers = (family: string) =>
	elements.filter((entry) => familyOf(entry) === family);

/** Placement, transfer and clipboard metadata for a generated list. The four
 * creation choices and the source editor use withFeed, never a legacy writer. */
export const liveFeed: CoreCardType = {
	type: 'liveFeed',
	cardType: 'liveFeed',
	level: 'cell',
	meta: { name: 'Live feed', icon: '' },
	size: { default: { width: 8, height: 5 }, wide: { default: { width: 4, height: 5 } } },
	match: (node) => !!configuredFeed(node),
	read: (node) => ({ feed: configuredFeed(node) }),
	write: () => ({ error: 'Use Edit source to make changes.' })
};
const liveElement: Element = {
	type: liveFeed,
	name: 'Live feed',
	icon: Rss,
	group: 'Writing & reading',
	keywords: '',
	sections: ['grid', 'links']
};
export const elementOf = (cardType: string | undefined) =>
	cardType === liveFeed.cardType
		? liveElement
		: elements.find((entry) => entry.type.cardType === cardType);

/** Prefer the editor kind: a row of icons and a single icon share a cardType. */
export const elementFor = (type: CoreCardType | undefined) =>
	elements.find((entry) => entry.type.type === type?.type) ?? elementOf(type?.cardType);

/**
 * The registry the core uses for `editCard`, levels and pasted URLs: every core type. Views are
 * Blento's (drawn by the editor through the `Item` bridge), so `view` is a stand-in here.
 */
function buildRegistry(types: readonly AnyPureCardType[]): CardRegistry {
	const full = types.map((type) => ({
		...type,
		view: () => Promise.reject(new Error('drawn through the Item bridge'))
	})) as unknown as AnyCardType[];
	const offered = new Set(elements.map((entry) => entry.type.type));
	const match = (node: PageNode): CardMatch => {
		let found: AnyCardType | null = null;
		for (const type of full) {
			if (type.match(node) && (!found || (type.priority ?? 0) > (found.priority ?? 0)))
				found = type;
		}
		return found ? { type: found, level: found.level } : { type: null, level: 'cell' };
	};
	const fromUrl = (url: URL) => {
		let best: { type: AnyCardType; settings: unknown; priority: number } | null = null;
		for (const type of full) {
			if (!offered.has(type.type)) continue;
			const settings =
				type.type === 'bigsocial' ? bigSocialSettings(url.href) : type.create?.fromUrl?.(url);
			if (!settings) continue;
			const priority = type.create?.priority ?? 0;
			if (!best || priority > best.priority) best = { type, settings, priority };
		}
		return best && { type: best.type, settings: best.settings };
	};
	const registry: CardRegistry = {
		types: full,
		match,
		byType: (name) => full.find((type) => type.type === name),
		offered: () => full.filter((type) => offered.has(type.type)),
		fromUrl,
		fromFile: () => null,
		csp() {
			const out = {
				frame: [] as string[],
				img: [] as string[],
				media: [] as string[],
				connect: [] as string[]
			};
			for (const key of Object.keys(out) as (keyof typeof out)[]) {
				out[key] = [...new Set(full.flatMap((type) => type.csp?.[key] ?? []))].sort();
			}
			return out;
		},
		offer: () => registry
	};
	return registry;
}

export const registry: CardRegistry = buildRegistry(cardTypes);

/** The search words of an element: its name, its other names and its group. */
export function matches(entry: Element, query: string[]): boolean {
	const words = query.flatMap((word) => word.split(/[^a-z0-9]+/)).filter(Boolean);
	const family = entry.family ? FAMILIES[entry.family] : '';
	const hay =
		`${entry.name} ${entry.tile ?? ''} ${family} ${entry.variant ?? ''} ${entry.keywords} ${entry.group} ${GROUP_WORDS[entry.group]} ${entry.type.meta.name}`
			.toLowerCase()
			.split(/[^a-z0-9]+/);
	return words.every((word) => hay.some((part) => part.startsWith(word)));
}
