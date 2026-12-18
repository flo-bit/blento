/**
 * The card registry of the v3 editor (spec §3.3): the kit's core pack (49 types, pure halves) with
 * Blento's rendering. The view of every type is Blento's existing card component through the
 * `Item` bridge (`Leaf.svelte`), as the published site draws it; it moves to the kit's views with
 * the renderer track (R4c+, R5a).
 *
 * The element chooser follows `elements`: the core types that can be created, grouped and named
 * as in the round-3 prototype (Basics, Utilities, Media, Social, Content, Visual), with icons and
 * search words.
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
import { configuredFeed } from '../page/feed.ts';
import { blocks, isBlock } from '../page/blocks.ts';
import { sections, type SectionKind } from '../page/sections.ts';

/** The groups of the chooser, in order. */
export const GROUPS = ['Basics', 'Utilities', 'Media', 'Social', 'Content', 'Visual'] as const;
export type Group = (typeof GROUPS)[number];

export interface Element {
	type: CoreCardType;
	name: string;
	icon: IconNode;
	group: Group;
	keywords: string;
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

const SPECS: Spec[] = [
	// Basics
	{
		cardType: 'link',
		sections: ['grid', 'links'],
		name: 'Link',
		icon: Link,
		group: 'Basics',
		keywords: 'url website bookmark'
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
		cardType: 'mapLocation',
		name: 'Map',
		icon: MapPin,
		group: 'Utilities',
		keywords: 'location place city where',
		needs: 'create'
	},
	// Utilities
	{
		cardType: 'clock',
		sections: ['grid', 'links'],
		name: 'Clock',
		icon: Clock,
		group: 'Utilities',
		keywords: 'time timezone'
	},
	{
		cardType: 'countdown',
		sections: ['grid', 'links'],
		name: 'Countdown',
		icon: Hourglass,
		group: 'Utilities',
		keywords: 'date days until launch timer'
	},
	{
		cardType: 'vcard',
		sections: ['grid', 'links'],
		name: 'Contact card',
		icon: Contact,
		group: 'Utilities',
		keywords: 'vcard phone email address save'
	},
	// Media
	{
		cardType: 'youtubeVideo',
		name: 'YouTube',
		icon: Play,
		group: 'Media',
		keywords: 'video',
		needs: 'create'
	},
	{
		cardType: 'video',
		name: 'Video',
		icon: Video,
		group: 'Media',
		keywords: 'movie clip mp4',
		needs: 'create'
	},
	{
		cardType: 'gif',
		name: 'GIF',
		icon: ImagePlay,
		group: 'Media',
		keywords: 'giphy animation',
		needs: 'create'
	},
	{
		cardType: 'spotify-list-embed',
		name: 'Spotify',
		icon: Music,
		group: 'Media',
		keywords: 'music song album playlist podcast',
		needs: 'create'
	},
	{
		cardType: 'apple-music-embed',
		name: 'Apple Music',
		icon: Music,
		group: 'Media',
		keywords: 'music song album playlist',
		needs: 'create'
	},
	{
		cardType: 'bandcamp-embed',
		name: 'Bandcamp',
		icon: Disc3,
		group: 'Media',
		keywords: 'music album',
		needs: 'create'
	},
	{
		cardType: 'soundcloud-embed',
		name: 'SoundCloud',
		icon: Waves,
		group: 'Media',
		keywords: 'music track',
		needs: 'create'
	},
	{
		cardType: 'plyr-fm',
		name: 'plyr.fm song',
		icon: Podcast,
		group: 'Media',
		keywords: 'music track audio',
		needs: 'create'
	},
	{
		cardType: 'plyr-fm-collection',
		name: 'plyr.fm playlist',
		icon: Podcast,
		group: 'Media',
		keywords: 'music album audio',
		needs: 'create'
	},
	{
		cardType: 'blueskyMedia',
		name: 'Bluesky media',
		icon: Images,
		group: 'Media',
		keywords: 'photo video post',
		needs: 'create'
	},
	{
		cardType: 'grain-gallery',
		sections: ['grid', 'links'],
		name: 'Photo gallery',
		icon: Images,
		group: 'Media',
		keywords: 'photos pictures album grain',
		needs: 'create'
	},
	{
		cardType: 'latestLivestream',
		name: 'Latest livestream',
		icon: Radio,
		group: 'Media',
		keywords: 'stream live streamplace'
	},
	{
		cardType: 'listenbrainzNowPlaying',
		name: 'ListenBrainz now playing',
		icon: AudioLines,
		group: 'Media',
		keywords: 'music listening',
		needs: 'create'
	},
	{
		cardType: 'listenbrainzRecentListens',
		name: 'ListenBrainz listens',
		icon: AudioLines,
		group: 'Media',
		keywords: 'music listening scrobbles',
		needs: 'create'
	},
	{
		cardType: 'recentTealFMPlays',
		name: 'teal.fm plays',
		icon: AudioLines,
		group: 'Media',
		keywords: 'music songs listening scrobbles teal'
	},
	{
		cardType: 'recentRockskyPlays',
		name: 'Rocksky plays',
		icon: AudioLines,
		group: 'Media',
		keywords: 'music songs listening scrobbles'
	},
	{
		cardType: 'recentPopfeedReviews',
		name: 'Popfeed reviews',
		icon: Star,
		group: 'Media',
		keywords: 'movies books games ratings tv'
	},
	{
		cardType: 'statusphere',
		name: 'Status',
		icon: Smile,
		group: 'Media',
		keywords: 'emoji mood statusphere'
	},
	// Social
	{
		cardType: 'bigsocial',
		sections: ['grid', 'links'],
		name: 'Big social icon',
		icon: Share2,
		group: 'Basics',
		keywords:
			'single large socials media instagram youtube tiktok mastodon github icon germ profiles bluesky twitter linkedin twitch threads facebook discord'
	},
	{
		cardType: 'latestPost',
		name: 'Latest post',
		icon: MessageCircle,
		group: 'Social',
		keywords: 'bluesky newest'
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
		keywords: 'events going calendar'
	},
	{
		cardType: 'githubProfile',
		name: 'GitHub profile',
		icon: GitBranch,
		group: 'Social',
		keywords: 'code repos developer',
		needs: 'create'
	},
	{
		cardType: 'githubContributors',
		name: 'GitHub contributors',
		icon: GitBranch,
		group: 'Social',
		keywords: 'code repo developers people',
		needs: 'create'
	},
	{
		cardType: 'sembleCollection',
		name: 'Semble collection',
		icon: Bookmark,
		group: 'Social',
		keywords: 'links bookmarks reading',
		needs: 'create'
	},
	{
		cardType: 'atprotocollections',
		name: 'My Atmosphere',
		icon: Database,
		group: 'Social',
		keywords: 'my records collections data apps account'
	},
	{
		cardType: 'bufoStatus',
		name: 'Bufo status',
		icon: Smile,
		group: 'Social',
		keywords: 'frog emoji mood'
	},
	{
		cardType: 'rpgActor',
		name: 'RPG character',
		icon: Swords,
		group: 'Social',
		keywords: 'game sprite avatar'
	},
	{
		cardType: 'atmochiPet',
		name: 'Atmochi pet',
		icon: PawPrint,
		group: 'Social',
		keywords: 'atmochi tamagotchi creature sprite game'
	},
	{
		cardType: 'npmxLikes',
		name: 'npmx likes',
		icon: Heart,
		group: 'Social',
		keywords: 'npm packages javascript'
	},
	{
		cardType: 'margin',
		name: 'Margin highlights',
		icon: Highlighter,
		group: 'Social',
		keywords: 'annotations bookmarks reading quotes'
	},
	// Content
	{
		cardType: 'rssFeed',
		name: 'RSS feed',
		icon: Rss,
		group: 'Content',
		keywords: 'blog news articles atom'
	},
	{
		cardType: 'publicationList',
		name: 'Blog posts',
		icon: Newspaper,
		group: 'Content',
		keywords: 'articles writing publication'
	},
	{
		cardType: 'webtile',
		name: 'WebTile',
		icon: Blocks,
		group: 'Media',
		sections: ['grid', 'links'],
		keywords: 'web tile interactive mini app games widgets atmo apps'
	},
	// Visual
	{
		cardType: 'draw',
		name: 'Drawing',
		icon: Pencil,
		group: 'Visual',
		keywords: 'sketch doodle paint'
	},
	{
		cardType: 'fluid-text',
		name: 'Fluid text',
		icon: Type,
		group: 'Visual',
		keywords: 'big animated title effect',
		needs: 'create'
	}
];

/** The type a new card of a legacy card type is (the creatable one of its kinds). */
const cardTypes = [...coreCardTypes, webTile, atmochiPet];
const byType = new Map(
	cardTypes
		.filter((type) => type.create && type.type === type.cardType)
		.map((type) => [type.cardType, type])
);

/** Same section policy and card controls as a social tile, but a separate editor kind.
 * Only the single icon participates in Kit URL matching. */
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
			name: socialIcons.meta.name,
			keywords:
				'small list row links socials icons instagram youtube tiktok mastodon github germ profiles bluesky twitter linkedin twitch threads facebook discord'
		});
	return entries;
});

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
	group: 'Content',
	keywords: '',
	sections: ['grid', 'links']
};
export const elementOf = (cardType: string | undefined) =>
	cardType === liveFeed.cardType
		? liveElement
		: elements.find((entry) => entry.type.cardType === cardType);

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
	const hay = `${entry.name} ${entry.keywords} ${entry.group} ${entry.type.meta.name}`
		.toLowerCase()
		.split(/[^a-z0-9]+/);
	return words.every((word) => hay.some((part) => part.startsWith(word)));
}
