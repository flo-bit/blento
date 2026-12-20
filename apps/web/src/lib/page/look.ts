import type { PageNode } from '@atmo-dev/kit/page';
import { parsePlyrLink } from '@atmo-dev/kit/plyr-data';
import { buttonLooks } from './cards/button/looks.ts';

// A card's Look is an optional display hint, like `imageFrame`: it lives on the node's style, so
// it survives a change of content, copies with the card and is ignored by other readers.
// Absence inherits. Explicit Auto and unknown card hints retain the built-in appearance.

/** The drawing of a choice in the settings (`LookGlyph.svelte`). */
export type Glyph =
	| 'auto'
	| 'brand'
	| 'ink'
	| 'clear'
	| 'signature'
	| 'profile'
	| 'bare'
	| 'colour'
	| 'soft-circle'
	| 'solid-circle'
	| 'soft-square'
	| 'solid-square'
	| 'split'
	| 'poster'
	| 'ticket'
	| 'rows'
	| 'grid'
	| 'mosaic'
	| 'stack'
	| 'strip'
	| 'feature'
	| 'cover'
	| 'type'
	| 'disc'
	| 'dial'
	| 'quote'
	| 'chart'
	| 'map'
	| 'streets'
	| 'paragraph'
	| 'note'
	| 'code'
	| 'highlight'
	| 'icon'
	| 'pull'
	| 'commits';

export interface LookChoice {
	id: string;
	name: string;
	glyph: Glyph;
}

export const AUTO = 'auto';
const auto: LookChoice = { id: AUTO, name: 'Auto', glyph: 'auto' };
const look = (id: string, name: string, glyph: Glyph): LookChoice => ({ id, name, glyph });

const music = [
	look('list', 'List', 'rows'),
	look('artwork', 'Artwork', 'cover'),
	look('vinyl', 'Vinyl', 'disc'),
	look('shelf', 'Shelf', 'grid')
];
const events = [
	look('split', 'Split', 'split'),
	look('poster', 'Poster', 'poster'),
	look('ticket', 'Ticket', 'ticket')
];
const articles = [
	look('feature', 'Feature', 'feature'),
	look('index', 'Index', 'rows'),
	look('magazine', 'Magazine', 'grid')
];

/**
 * The looks a card type offers besides Auto, by legacy card type. To add one: name it here and
 * draw it in the type's view. Removing one is safe too: saved cards fall back to Auto.
 */
const CHOICES: Readonly<Record<string, readonly LookChoice[]>> = {
	bigsocial: [
		look('brand', 'Brand', 'brand'),
		look('ink', 'Ink', 'ink'),
		look('clear', 'Clear', 'clear'),
		look('signature', 'Signature', 'signature'),
		look('profile', 'Profile', 'profile')
	],
	'social-icons': [
		look('bare', 'Bare', 'bare'),
		look('colour', 'Colour', 'colour'),
		look('soft-circle', 'Soft circle', 'soft-circle'),
		look('solid-circle', 'Solid circle', 'solid-circle'),
		look('soft-square', 'Soft square', 'soft-square'),
		look('solid-square', 'Solid square', 'solid-square')
	],
	atprotocollections: [
		look('grid', 'Grid', 'grid'),
		look('list', 'List', 'rows'),
		look('technical', 'Collections', 'type')
	],
	vcard: [look('portrait', 'Portrait', 'poster'), look('split', 'Business', 'split')],
	text: [
		look('display', 'Display', 'type'),
		look('quote', 'Quote', 'pull'),
		look('note', 'Note', 'note'),
		look('code', 'Code', 'code'),
		look('highlight', 'Highlight', 'highlight')
	],
	button: [
		...Object.entries(buttonLooks).map(([id, name]) => look(id, name, 'type')),
		look('filled', 'Filled', 'cover'),
		look('outline', 'Outline', 'ticket'),
		look('minimal', 'Minimal', 'type')
	],
	event: [...events, look('classic', 'Classic', 'cover')],
	upcomingEvents: [...events, look('list', 'List', 'rows')],
	'grain-gallery': [
		look('mosaic', 'Mosaic', 'mosaic'),
		look('stack', 'Stack', 'stack'),
		look('filmstrip', 'Filmstrip', 'strip'),
		look('featured', 'Featured', 'feature')
	],
	recentPopfeedReviews: [
		look('shelf', 'Posters', 'grid'),
		look('featured', 'Featured', 'feature'),
		look('compact', 'Review', 'split'),
		look('cinematic', 'Cinematic', 'poster')
	],
	'plyr-fm': music.slice(1, 3),
	'plyr-fm-collection': [...music.slice(1, 3), look('album', 'Album', 'feature')],
	recentTealFMPlays: music,
	recentRockskyPlays: music,
	listenbrainzRecentListens: music,
	publicationList: articles,
	rssFeed: articles,
	latestPost: [look('quote', 'Text first', 'quote'), look('media', 'Media first', 'cover')],
	blueskyPost: [look('quote', 'Text first', 'quote'), look('media', 'Media first', 'cover')],
	pinnedPost: [look('quote', 'Text first', 'quote'), look('media', 'Media first', 'cover')],
	link: [
		look('editorial', 'Editorial', 'feature'),
		look('minimal', 'Minimal', 'type'),
		look('icon', 'Icon', 'icon'),
		look('tangled', 'Tangled', 'rows'),
		look('tickets', 'Issues & PRs', 'chart'),
		look('commits', 'Commits', 'commits')
	],
	githubProfile: [look('github', 'GitHub colors', 'chart'), look('stats', 'Numbers', 'type')],
	npmxLikes: [look('shelf', 'Details', 'feature')],
	clock: [look('analog', 'Analog', 'dial'), look('stacked', 'Stacked', 'type')],
	countdown: [look('calendar', 'Calendar', 'ticket'), look('type', 'Type', 'type')],
	githubContributors: [look('repository', 'Repository', 'feature'), look('people', 'List', 'rows')],
	mapLocation: [look('watercolor', 'Watercolor', 'map'), look('standard', 'Standard', 'streets')],
	friends: [look('people', 'List', 'rows')],
	margin: [look('quote', 'Quotes', 'quote')],
	sembleCollection: [look('feature', 'Feature', 'feature')],
	latestLivestream: [look('compact', 'No picture', 'type')],
	// Auto is metric.
	forMyActivity: [look('miles', 'Miles', 'type')],
	forMyWeek: [look('miles', 'Miles', 'type')]
};

/** Every choice of a card type, Auto first. Empty when the type has one look only. */
export function looksOf(cardType: string | undefined): readonly LookChoice[] {
	const own = cardType && Object.hasOwn(CHOICES, cardType) ? CHOICES[cardType] : undefined;
	return own ? [cardType === 'text' ? look(AUTO, 'Paragraph', 'paragraph') : auto, ...own] : [];
}

export interface LookThemes {
	page?: unknown;
	site?: unknown;
}

/** As with header and typography, these are optional app hints on Kit's open inline theme. */
export function cardLooks(theme: unknown): Record<string, unknown> {
	const hints = (theme as { cardLooks?: unknown } | null)?.cardLooks;
	return hints && typeof hints === 'object' && !Array.isArray(hints)
		? (hints as Record<string, unknown>)
		: {};
}

/** Older collections can only show the provider frame, not a native tracklist. */
export function supportsAlbum(href: unknown) {
	const link = typeof href === 'string' && parsePlyrLink(href);
	return !!link && !!link.uri && (link.kind === 'album' || link.kind === 'playlist');
}

/** Source-specific choices are never inherited by unrelated links. */
export function eligibleLooks(cardType: string | undefined, href?: unknown) {
	const all = looksOf(cardType);
	if (cardType === 'plyr-fm-collection' && !supportsAlbum(href))
		return all.filter(({ id }) => id !== 'album');
	if (cardType !== 'link') return all;
	const tangled =
		typeof href === 'string' &&
		/^https:\/\/tangled\.(org|sh)\/[^/?#]+/i.test(href) &&
		URL.canParse(href);
	const profile = tangled && /^\/[^/]+\/?$/.test(new URL(href).pathname);
	return all.filter(({ id }) =>
		id === 'tangled' ? tangled : !['tickets', 'commits'].includes(id) || profile
	);
}

// A fallback, not an override: older maps and explicit Auto keep their original tiles.
export const newMapStyle = { mapDefault: 'watercolor' } as const;

export function inheritedLook(
	cardType: string,
	themes: LookThemes,
	href?: unknown,
	style?: unknown
): string {
	const choices = eligibleLooks(cardType, href);
	for (const theme of [themes.page, themes.site]) {
		const value = cardLooks(theme)[cardType];
		if (typeof value === 'string' && choices.some((choice) => choice.id === value)) return value;
	}
	if (
		cardType === 'mapLocation' &&
		(style as typeof newMapStyle | undefined)?.mapDefault === 'watercolor'
	)
		return 'watercolor';
	return AUTO;
}

export function explicitLook(style: unknown): unknown {
	return (style as { look?: unknown } | null)?.look;
}

/** The stored look of a card when this build draws it, else `auto`. */
export function readLook(cardType: string | undefined, style: unknown): string {
	const value = explicitLook(style);
	if (typeof value !== 'string') return AUTO;
	return looksOf(cardType).some((choice) => choice.id === value) ? value : AUTO;
}

/** The look a view should draw from its settings (`readNode` puts a valid one there). */
export function lookOf(settings: unknown, cardType: string): string {
	return readLook(cardType, settings);
}

export function withLook(node: PageNode, cardType: string | undefined, value?: string): PageNode {
	if (value !== undefined && !looksOf(cardType).some((choice) => choice.id === value)) return node;
	const next = { ...node };
	const style: PageNode['style'] & { look?: string } = { ...node.style };
	if (value === undefined) delete style.look;
	else style.look = value;
	if (Object.keys(style).length) next.style = style;
	else delete next.style;
	return next;
}
