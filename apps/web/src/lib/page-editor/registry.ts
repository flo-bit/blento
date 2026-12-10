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

/** The groups of the chooser, in order. */
export const GROUPS = ['Basics', 'Utilities', 'Media', 'Social', 'Content', 'Visual'] as const;
export type Group = (typeof GROUPS)[number];

export interface Element {
	type: CoreCardType;
	name: string;
	icon: IconNode;
	group: Group;
	keywords: string;
	/** Only in a card grid; not offered in a links column. */
	gridOnly?: boolean;
	/**
	 * What it needs before it shows anything: the settings field that opens focused when it is
	 * added, or `create` for types that are made with Blento's creation dialog (a map's place).
	 */
	needs?: { field: string } | 'create';
}

type Spec = Omit<Element, 'type'> & { cardType: string };

const SPECS: Spec[] = [
	// Basics
	{
		cardType: 'link',
		name: 'Link',
		icon: Link,
		group: 'Basics',
		keywords: 'url website bookmark',
		needs: { field: 'href' }
	},
	{
		cardType: 'text',
		name: 'Text',
		icon: StickyNote,
		group: 'Basics',
		keywords: 'note paragraph words markdown'
	},
	{
		cardType: 'image',
		name: 'Image',
		icon: Image,
		group: 'Basics',
		keywords: 'photo picture',
		needs: { field: 'image' }
	},
	{
		cardType: 'button',
		name: 'Button',
		icon: MousePointerClick,
		group: 'Basics',
		keywords: 'cta call to action link',
		needs: { field: 'href' }
	},
	{
		cardType: 'section',
		name: 'Heading',
		icon: Heading,
		group: 'Basics',
		keywords: 'title section divider'
	},
	{
		cardType: 'mapLocation',
		name: 'Map',
		icon: MapPin,
		group: 'Basics',
		keywords: 'location place city where',
		gridOnly: true,
		needs: 'create'
	},
	// Utilities
	{ cardType: 'clock', name: 'Clock', icon: Clock, group: 'Utilities', keywords: 'time timezone' },
	{
		cardType: 'countdown',
		name: 'Countdown',
		icon: Hourglass,
		group: 'Utilities',
		keywords: 'date days until launch timer',
		needs: { field: 'targetDate' }
	},
	{
		cardType: 'vcard',
		name: 'Contact card',
		icon: Contact,
		group: 'Utilities',
		keywords: 'vcard phone email address save',
		needs: 'create'
	},
	// Media
	{
		cardType: 'youtubeVideo',
		name: 'YouTube',
		icon: Play,
		group: 'Media',
		keywords: 'video',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'video',
		name: 'Video',
		icon: Video,
		group: 'Media',
		keywords: 'movie clip mp4',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'gif',
		name: 'GIF',
		icon: ImagePlay,
		group: 'Media',
		keywords: 'giphy animation',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'spotify-list-embed',
		name: 'Spotify',
		icon: Music,
		group: 'Media',
		keywords: 'music song album playlist podcast',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'apple-music-embed',
		name: 'Apple Music',
		icon: Music,
		group: 'Media',
		keywords: 'music song album playlist',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'bandcamp-embed',
		name: 'Bandcamp',
		icon: Disc3,
		group: 'Media',
		keywords: 'music album',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'soundcloud-embed',
		name: 'SoundCloud',
		icon: Waves,
		group: 'Media',
		keywords: 'music track',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'plyr-fm',
		name: 'plyr.fm song',
		icon: Podcast,
		group: 'Media',
		keywords: 'music track audio',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'plyr-fm-collection',
		name: 'plyr.fm playlist',
		icon: Podcast,
		group: 'Media',
		keywords: 'music album audio',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'blueskyMedia',
		name: 'Bluesky media',
		icon: Images,
		group: 'Media',
		keywords: 'photo video post',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'grain-gallery',
		name: 'Photo gallery',
		icon: Images,
		group: 'Media',
		keywords: 'photos pictures album grain',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'latestLivestream',
		name: 'Latest livestream',
		icon: Radio,
		group: 'Media',
		keywords: 'stream live streamplace',
		gridOnly: true
	},
	{
		cardType: 'listenbrainzNowPlaying',
		name: 'ListenBrainz now playing',
		icon: AudioLines,
		group: 'Media',
		keywords: 'music listening',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'listenbrainzRecentListens',
		name: 'ListenBrainz listens',
		icon: AudioLines,
		group: 'Media',
		keywords: 'music listening scrobbles',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'recentTealFMPlays',
		name: 'teal.fm plays',
		icon: AudioLines,
		group: 'Media',
		keywords: 'music songs listening scrobbles teal',
		gridOnly: true
	},
	{
		cardType: 'recentRockskyPlays',
		name: 'Rocksky plays',
		icon: AudioLines,
		group: 'Media',
		keywords: 'music songs listening scrobbles',
		gridOnly: true
	},
	{
		cardType: 'recentPopfeedReviews',
		name: 'Popfeed reviews',
		icon: Star,
		group: 'Media',
		keywords: 'movies books games ratings tv',
		gridOnly: true
	},
	{
		cardType: 'statusphere',
		name: 'Status',
		icon: Smile,
		group: 'Media',
		keywords: 'emoji mood statusphere',
		gridOnly: true
	},
	// Social
	{
		cardType: 'bigsocial',
		name: 'Social icon',
		icon: Share2,
		group: 'Social',
		keywords: 'instagram youtube tiktok mastodon github icon germ',
		needs: 'create'
	},
	{
		cardType: 'latestPost',
		name: 'Latest post',
		icon: MessageCircle,
		group: 'Social',
		keywords: 'bluesky newest',
		gridOnly: true
	},
	{
		cardType: 'blueskyPost',
		name: 'Bluesky post',
		icon: MessageCircle,
		group: 'Social',
		keywords: 'skeet tweet',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'blueskyFeed',
		name: 'Bluesky feed',
		icon: Rss,
		group: 'Social',
		keywords: 'posts timeline',
		gridOnly: true,
		needs: { field: 'handle' }
	},
	{
		cardType: 'friends',
		name: 'Friends',
		icon: Users,
		group: 'Social',
		keywords: 'people accounts avatars',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'guestbook',
		name: 'Guestbook',
		icon: BookOpen,
		group: 'Social',
		keywords: 'comments visitors sign',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'event',
		name: 'Event',
		icon: CalendarDays,
		group: 'Social',
		keywords: 'calendar rsvp meetup',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'upcomingEvents',
		name: 'Upcoming events',
		icon: CalendarDays,
		group: 'Social',
		keywords: 'calendar rsvp meetup list',
		gridOnly: true
	},
	{
		cardType: 'upcomingRsvps',
		name: 'My RSVPs',
		icon: CalendarDays,
		group: 'Social',
		keywords: 'events going calendar',
		gridOnly: true
	},
	{
		cardType: 'githubProfile',
		name: 'GitHub profile',
		icon: GitBranch,
		group: 'Social',
		keywords: 'code repos developer',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'githubContributors',
		name: 'GitHub contributors',
		icon: GitBranch,
		group: 'Social',
		keywords: 'code repo developers people',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'sembleCollection',
		name: 'Semble collection',
		icon: Bookmark,
		group: 'Social',
		keywords: 'links bookmarks reading',
		gridOnly: true,
		needs: 'create'
	},
	{
		cardType: 'atprotocollections',
		name: 'My records',
		icon: Database,
		group: 'Social',
		keywords: 'collections data apps account',
		gridOnly: true
	},
	{
		cardType: 'bufoStatus',
		name: 'Bufo status',
		icon: Smile,
		group: 'Social',
		keywords: 'frog emoji mood',
		gridOnly: true
	},
	{
		cardType: 'rpgActor',
		name: 'RPG character',
		icon: Swords,
		group: 'Social',
		keywords: 'game sprite avatar',
		gridOnly: true
	},
	{
		cardType: 'npmxLikes',
		name: 'npmx likes',
		icon: Heart,
		group: 'Social',
		keywords: 'npm packages javascript',
		gridOnly: true
	},
	{
		cardType: 'margin',
		name: 'Margin highlights',
		icon: Highlighter,
		group: 'Social',
		keywords: 'annotations bookmarks reading quotes',
		gridOnly: true
	},
	// Content
	{
		cardType: 'rssFeed',
		name: 'RSS feed',
		icon: Rss,
		group: 'Content',
		keywords: 'blog news articles atom',
		gridOnly: true,
		needs: { field: 'href' }
	},
	{
		cardType: 'publicationList',
		name: 'Blog posts',
		icon: Newspaper,
		group: 'Content',
		keywords: 'articles writing publication',
		gridOnly: true
	},
	// Visual
	{
		cardType: 'draw',
		name: 'Drawing',
		icon: Pencil,
		group: 'Visual',
		keywords: 'sketch doodle paint',
		gridOnly: true
	},
	{
		cardType: 'fluid-text',
		name: 'Fluid text',
		icon: Type,
		group: 'Visual',
		keywords: 'big animated title effect',
		gridOnly: true,
		needs: 'create'
	}
];

/** The type a new card of a legacy card type is (the creatable one of its kinds). */
const byType = new Map(
	coreCardTypes
		.filter((type) => type.create && type.type === type.cardType)
		.map((type) => [type.cardType, type])
);

/** The elements the chooser offers, in its order. */
export const elements: Element[] = SPECS.flatMap(({ cardType, ...rest }) => {
	const type = byType.get(cardType);
	return type?.create ? [{ type, ...rest }] : [];
});

export const elementOf = (cardType: string | undefined) =>
	elements.find((entry) => entry.type.cardType === cardType);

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
			const settings = type.create?.fromUrl?.(url);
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

export const registry: CardRegistry = buildRegistry(coreCardTypes);

/** The search words of an element: its name, its other names and its group. */
export function matches(entry: Element, query: string[]): boolean {
	const words = query.flatMap((word) => word.split(/[^a-z0-9]+/)).filter(Boolean);
	const hay = `${entry.name} ${entry.keywords} ${entry.group} ${entry.type.meta.name}`
		.toLowerCase()
		.split(/[^a-z0-9]+/);
	return words.every((word) => hay.some((part) => part.startsWith(word)));
}
