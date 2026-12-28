import type { PageNode } from '@atmo-dev/kit/page';
import {
	Bookmark,
	CalendarDays,
	Images,
	MessageCircle,
	Newspaper,
	Rss,
	type IconNode
} from '@sketchyicons/svelte';
import { readFeed, type Feed } from '../page/feed.ts';
import { grainAddress } from '../page/cards/grain/grain.ts';
import { elementOf, type Element, type Group } from './registry.ts';

export type IntegrationTarget = {
	kind: 'standalone' | 'tile' | 'gallery';
	accepts: (element: Element) => boolean;
	feeds: boolean;
	hasOwner?: boolean;
};
export type IntegrationChoice =
	| { kind: 'feed'; feed: Feed }
	| { kind: 'card'; element: Element; settings: Record<string, unknown> };
const apps = [
	{
		id: 'bluesky',
		name: 'Bluesky',
		group: 'Social',
		keywords:
			'bsky profile latest recent pinned pin posts post feed social photos video media skeet tweet',
		icon: MessageCircle
	},
	{
		id: 'articles',
		name: 'Articles',
		group: 'Writing & reading',
		keywords:
			'blog posts articles article writing publication standard.site leaflet pckt offprint substack medium atmosphere latest recent rss atom news feed newsletter',
		icon: Newspaper
	},
	{
		id: 'collections',
		name: 'Collections',
		group: 'Writing & reading',
		keywords: 'semble collection cosmik links bookmarks reading',
		icon: Bookmark
	},
	{
		id: 'events',
		name: 'Events',
		group: 'Social',
		keywords:
			'calendar meetup rsvp rsvps going attending atmo.rsvp smokesignal upcoming next event luma lu.ma eventbrite ra.co resident advisor guild.host ical ics',
		icon: CalendarDays
	},
	{
		id: 'grain',
		name: 'Grain',
		group: 'Photos & video',
		keywords: 'photo gallery photos pictures album',
		icon: Images
	},
	{ id: 'rss', name: 'RSS', group: 'Writing & reading', keywords: 'atom news feed blog', icon: Rss }
] as const satisfies readonly {
	id: string;
	name: string;
	group: Group;
	keywords: string;
	icon: IconNode;
}[];
export type App = (typeof apps)[number];
/** The owner's upcoming events, soonest first: one for Next event, five for Upcoming events. */
export const eventFeed = (count: number): Feed => ({
	sources: [{ kind: 'events', count, soonest: true }],
	count
});
/** The app that now offers a former chooser entry. */
const SOURCE_APPS: Record<string, App['id']> = {
	blueskyPost: 'bluesky',
	latestPost: 'bluesky',
	pinnedPost: 'bluesky',
	blueskyFeed: 'bluesky',
	blueskyMedia: 'bluesky',
	event: 'events',
	upcomingEvents: 'events',
	upcomingRsvps: 'events',
	'grain-gallery': 'grain',
	rssFeed: 'articles',
	publicationList: 'articles',
	sembleCollection: 'collections'
};
export const appOf = (element: Element) => SOURCE_APPS[element.type.cardType];
export function isSourceElement(element: Element) {
	return [
		'blueskyPost',
		'latestPost',
		'pinnedPost',
		'blueskyFeed',
		'blueskyMedia',
		'event',
		'upcomingEvents',
		'grain-gallery',
		'rssFeed',
		'publicationList',
		'sembleCollection',
		// Offered inside Events.
		'upcomingRsvps'
	].includes(element.type.cardType);
}
export function allowedCard(target: IntegrationTarget, type: string) {
	const entry = elementOf(type);
	return entry && target.accepts(entry) ? entry : undefined;
}
/** Now offers the owner's Latest post, but cannot take a pasted account or post. */
export function integrationEntries(target: IntegrationTarget, initial?: string): App[] {
	const empty = target.kind === 'gallery';
	return apps.filter((app) => {
		switch (app.id) {
			case 'bluesky':
				return (
					empty ||
					target.feeds ||
					allowedCard(target, 'blueskyPost') ||
					(!initial && allowedCard(target, 'latestPost')) ||
					allowedCard(target, 'image')
				);
			case 'collections':
				return !empty && !!allowedCard(target, 'sembleCollection');
			case 'grain':
				return empty || allowedCard(target, 'grain-gallery');
			// A single article or feed item is an ordinary Link.
			case 'articles':
			case 'rss':
				return !empty && (target.feeds || !!allowedCard(target, 'link'));
			case 'events':
				return (
					!empty &&
					((target.feeds && target.hasOwner) ||
						!!allowedCard(target, 'event') ||
						!!allowedCard(target, 'upcomingRsvps'))
				);
			default:
				return !empty && target.feeds;
		}
	});
}
export function sourceForUrl(url: string) {
	if (grainAddress(url)) return 'grain';
	if (/^https?:\/\/bsky\.app\/profile\/[^/?#]+(?:\/post\/[^/?#]+)?\/?(?:[?#].*)?$/i.test(url))
		return 'bluesky';
	if (/^https:\/\/atmo\.rsvp\/p\/[^/?#]+\/e\/[^/?#]+/i.test(url)) return 'events';
	if (/^https?:\/\/[^\s]+(?:\/(?:feed|atom|rss)|\.(?:rss|xml|atom))\/?(?:[?#].*)?$/i.test(url))
		return 'rss';
}
export function isConnected(section: PageNode) {
	return !!readFeed(section);
}
