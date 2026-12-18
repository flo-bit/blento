import type { PageNode } from '@atmo-dev/kit/page';
import { newCardNode, everyId } from '@atmo-dev/kit/page-editor/core';
import { CalendarDays, Images, MessageCircle, Newspaper, Rss } from '@sketchyicons/svelte';
import { readFeed, withFeed, type Feed } from '../page/feed.ts';
import { grainAddress } from '../page/cards/grain/grain.ts';
import type { EditorState } from './editor.svelte.ts';
import { elementOf, type Element } from './registry.ts';

export type IntegrationTarget = {
	kind: 'standalone' | 'tile' | 'gallery' | 'images';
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
		keywords: 'bsky profile latest recent posts social photos video media skeet tweet',
		icon: MessageCircle
	},
	{
		id: 'articles',
		name: 'Articles',
		keywords:
			'blog posts articles writing publication standard.site leaflet pckt offprint atmosphere',
		icon: Newspaper
	},
	{
		id: 'events',
		name: 'Events',
		keywords: 'calendar meetup rsvp atmo.rsvp smokesignal upcoming next event',
		icon: CalendarDays
	},
	{ id: 'grain', name: 'Grain', keywords: 'gallery photos pictures album', icon: Images },
	{ id: 'rss', name: 'RSS', keywords: 'atom news feed blog', icon: Rss }
];
export function isSourceElement(element: Element) {
	return [
		'blueskyPost',
		'latestPost',
		'blueskyFeed',
		'blueskyMedia',
		'event',
		'upcomingEvents',
		'grain-gallery',
		'rssFeed',
		'publicationList'
	].includes(element.type.cardType);
}
export function allowedCard(target: IntegrationTarget, type: string) {
	const entry = elementOf(type);
	return entry && target.accepts(entry) ? entry : undefined;
}
export function integrationEntries(target: IntegrationTarget) {
	const empty = target.kind === 'gallery';
	if (target.kind === 'images')
		return apps.filter((app) => app.id === 'bluesky' && !!allowedCard(target, 'image'));
	return apps.filter((app) => {
		switch (app.id) {
			case 'bluesky':
				return (
					empty ||
					target.feeds ||
					allowedCard(target, 'blueskyPost') ||
					allowedCard(target, 'latestPost') ||
					allowedCard(target, 'image')
				);
			case 'grain':
				return empty || allowedCard(target, 'grain-gallery');
			case 'events':
				return !empty && ((target.feeds && target.hasOwner) || allowedCard(target, 'event'));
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
export function grainChild(section: PageNode) {
	const child = section.children?.length === 1 ? section.children[0] : undefined;
	return section.preset === 'gallery' &&
		child &&
		grainAddress((child.content as { uri?: string })?.uri)
		? child
		: undefined;
}
export function isConnected(section: PageNode) {
	return !!readFeed(section) || !!grainChild(section);
}

/** A populated gallery, even an unavailable source, must never be treated as an empty slot. */
export function connectGallery(ed: EditorState, section: PageNode, choice: IntegrationChoice) {
	const current = ed.find(section.id)?.node;
	if (
		current !== section ||
		current.preset !== 'gallery' ||
		current.children?.length ||
		current.generatedChildren ||
		current.inputs?.length
	)
		return false;
	if (choice.kind === 'card') {
		if (
			choice.element.type.cardType !== 'grain-gallery' ||
			!grainAddress(choice.settings.galleryUri)
		)
			return false;
		const ids = everyId(ed.sections);
		let id = 'grain';
		while (ids.has(id)) id += '-1';
		const made = newCardNode(choice.element.type, choice.settings, {
			id,
			page: ed.page.key ?? ed.open,
			did: ed.did
		});
		return !('error' in made) && ed.replaceBlock({ ...current, children: [made.node] }, made.tasks);
	}
	const { feed } = choice;
	if (feed.sources.length !== 1 || feed.sources[0].kind !== 'posts' || !feed.sources[0].mediaOnly)
		return false;
	// Kit distinguishes a generated list from a manual flow by the absence of children.
	const node = withFeed({ ...current, preset: 'list' }, { ...feed, presentation: 'gallery' });
	delete node.children;
	return !('error' in ed.core.run('replaceNode', { page: ed.open, node }));
}
