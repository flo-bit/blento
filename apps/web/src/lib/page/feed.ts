import { isCanonicalResourceUri, isDid, parseCanonicalResourceUri } from '@atcute/lexicons/syntax';
import {
	authorFeed,
	itemsBinding,
	listNode,
	OWNER,
	query,
	recordsBinding,
	repoRecords,
	TOOLS_ATMO,
	type PageNode
} from '@atmo-dev/kit/page';
import { isVideoFeed } from './youtube-channel.ts';
import { normalizeFeedUrl } from './cards/rss/util.ts';

export type FeedSource = {
	kind: 'blog' | 'events' | 'posts' | 'rss';
	count: number;
	publication?: string;
	authorDid?: string;
	mediaOnly?: boolean;
	/** Opt-in for personalized starters. Older feeds intentionally include reposts. */
	originalsOnly?: boolean;
	/** New photo choices count individual images. Older media lists count posts. */
	photosOnly?: boolean;
	url?: string;
	pins?: string[];
	soonest?: boolean;
};
export const presentations = [
	'stack',
	'list',
	'headlines',
	'grid',
	'featured',
	'carousel',
	'gallery'
] as const;
export type Presentation = (typeof presentations)[number];
export type Feed = { sources: FeedSource[]; count: number; presentation?: Presentation };

/** Gallery is opt-in. Existing posts-with-media lists, grids and carousels keep their view. */
export function gallerySources(sources: FeedSource[]) {
	return sources.length > 0 && sources.every((s) => s.kind === 'posts' && s.mediaOnly === true);
}

/** The layouts these sources can fill: Gallery needs photos, Titles needs titled entries. */
export function layoutsFor(sources: FeedSource[]): Presentation[] {
	return presentations.filter(
		(name) =>
			(name !== 'gallery' || gallerySources(sources)) &&
			(name !== 'headlines' || !sources.some((s) => s.kind === 'posts'))
	);
}

/** The closest layout the sources can still fill, so a source change never strands a view. */
export function fitPresentation(feed: Feed): Presentation | undefined {
	const current = feed.presentation;
	if (!current || layoutsFor(feed.sources).includes(current)) return current;
	return current === 'gallery' ? 'grid' : 'stack';
}

export const feedNames = {
	blog: 'Blog posts',
	posts: 'Bluesky posts',
	events: 'Upcoming events',
	rss: 'RSS feed'
};
export function familyOfSource(source: FeedSource) {
	switch (source.kind) {
		case 'blog':
			return 'Articles';
		case 'rss':
			return isVideoFeed(source.url) ? 'Videos' : 'Articles';
		case 'events':
			return 'Events';
		case 'posts':
			return source.mediaOnly === true ? 'Photos' : 'Posts';
	}
}
export function feedFamily(feed: Feed) {
	const names = new Set(feed.sources.map(familyOfSource));
	return names.size === 1 ? familyOfSource(feed.sources[0]) : undefined;
}
export const feedTitle = (feed: Feed) =>
	feedFamily(feed) ?? [...new Set(feed.sources.map(familyOfSource))].join(' · ');
export function photoLimit(feed?: Feed) {
	return feed && gallerySources(feed.sources) && feed.sources.every((s) => s.photosOnly === true)
		? feed.count
		: undefined;
}
export function bindingView(node?: PageNode) {
	const view = obj(node?.generatedChildren?.binding).view;
	return view === 'compact' || view === 'card' ? view : undefined;
}

/** A layout arranges entries. The binding still controls how much detail they contain. */
export function feedView(presentation?: Presentation, binding?: 'compact' | 'card') {
	return presentation && presentation !== 'stack' ? presentation : (binding ?? presentation);
}

/** Decide from the configured sources, not today's entries. A mixed feed can temporarily
 * contain only posts while its other sources are empty or unavailable. */
export function writingFeed(feed?: Feed) {
	return !!feed && feedFamily(feed) === 'Articles';
}

/** A Carousel projects each entry as Featured, but a default or stack feed
 * keeps the original non-editorial rendering even inside that section. */
export function writingLayout(feed?: Feed) {
	return !!feed?.presentation && feed.presentation !== 'stack' && writingFeed(feed);
}

export function postCarousel(feed?: Feed, owner?: string) {
	if (
		feed?.presentation !== 'carousel' ||
		photoLimit(feed) ||
		!feed.sources.length ||
		!feed.sources.every((s) => s.kind === 'posts')
	)
		return;
	const actor = feed.sources.length === 1 ? (feed.sources[0].authorDid ?? owner) : undefined;
	return actor ? { more: `https://bsky.app/profile/${encodeURIComponent(actor)}` } : {};
}

export function newFeed(kind: FeedSource['kind']): Feed {
	return {
		sources: [{ kind, count: 5, ...(kind === 'events' ? { soonest: true } : {}) }],
		count: 5
	};
}

const DOCUMENT = 'site.standard.document';
const EVENT = 'community.lexicon.calendar.event';
const RSS = 'tools.atmo.api.getRssFeed';
const obj = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

function count(value: unknown, max: number): number {
	if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > max)
		throw new Error(`Choose a whole number from 1 to ${max}.`);
	return value;
}

export function eventUri(value: string) {
	const match = /^https:\/\/atmo\.rsvp\/p\/(did:[^/?#]+)\/e\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(
		value.trim()
	);
	return match ? `at://${match[1]}/${EVENT}/${match[2]}` : value.trim();
}

function sourceOf(value: unknown): FeedSource {
	const { kind, publication, authorDid, url, count: limit, pins, soonest, ...extra } = obj(value);
	const n = count(limit, 20);
	if (
		(kind !== 'blog' && publication !== undefined) ||
		(kind !== 'rss' && url !== undefined) ||
		(kind !== 'posts' && authorDid !== undefined)
	)
		throw new Error('Unexpected feed source fields.');
	if (kind === 'events') {
		const source: FeedSource = { ...extra, kind, count: n };
		if (soonest !== undefined) {
			if (typeof soonest !== 'boolean') throw new Error('Choose an event order.');
			source.soonest = soonest;
		}
		if (pins !== undefined) {
			if (!Array.isArray(pins) || pins.length > 7) throw new Error('Choose up to 7 pinned events.');
			source.pins = Array.from(pins, (value) => {
				const uri = typeof value === 'string' ? eventUri(value) : '';
				if (!isCanonicalResourceUri(uri) || parseCanonicalResourceUri(uri).collection !== EVENT)
					throw new Error('Paste an atmo.rsvp event link.');
				return uri;
			});
		}
		return source;
	}
	if (pins !== undefined || soonest !== undefined)
		throw new Error('Only events can be pinned or sorted by start time.');
	if (kind === 'posts') {
		if (authorDid === undefined) return { ...extra, kind, count: n };
		const did = typeof authorDid === 'string' ? authorDid.trim() : '';
		if (!isDid(did)) throw new Error('Enter the account DID, starting with did:.');
		return { ...extra, kind, count: n, authorDid: did };
	}
	if (kind === 'blog') {
		if (publication === undefined) return { ...extra, kind, count: n };
		const uri = typeof publication === 'string' ? publication.trim() : '';
		if (
			!isCanonicalResourceUri(uri) ||
			parseCanonicalResourceUri(uri).collection !== 'site.standard.publication'
		)
			throw new Error('Enter a publication URI with a DID.');
		return { ...extra, kind, count: n, publication: uri };
	}
	if (kind === 'rss') {
		const href =
			typeof url === 'string' && /^https?:\/\/[^/]/i.test(url.trim())
				? normalizeFeedUrl(url)
				: undefined;
		if (href && href.length <= 2048) {
			const parsed = new URL(href);
			parsed.hash = '';
			if (!parsed.username && !parsed.password)
				return { ...extra, kind, count: n, url: parsed.href };
		}
		throw new Error('Enter an HTTP or HTTPS feed URL.');
	}
	throw new Error('Unknown feed source.');
}

export function validateFeed(value: unknown): Feed {
	const feed = obj(value);
	if (!Array.isArray(feed.sources) || !feed.sources.length || feed.sources.length > 8)
		throw new Error('Choose between 1 and 8 sources.');
	const sources = Array.from(feed.sources, sourceOf);
	const keys = sources.flatMap((s) => [
		s.publication ?? s.authorDid ?? s.url ?? s.kind,
		...(s.pins ?? [])
	]);
	if (keys.length > 8) throw new Error('Choose up to 8 sources, including pinned events.');
	if (new Set(keys).size !== keys.length) throw new Error('Choose each source only once.');
	const presentation =
		feed.presentation === 'gallery' && !gallerySources(sources)
			? 'grid'
			: presentations.find((name) => name === feed.presentation);
	return { sources, count: count(feed.count, 50), ...(presentation && { presentation }) };
}

/** A composition is opt-in. Never reinterpret a legacy card just because its input looks familiar. */
export function configuredFeed(node: PageNode): Feed | undefined {
	const feed = obj(node.style).feed;
	if (!node.generatedChildren || !feed) return;
	try {
		return validateFeed(feed);
	} catch {
		return;
	}
}

/** Also recognise ordinary Kit lists for editing, without opting them into merged rendering. */
export function readFeed(node: PageNode): Feed | undefined {
	if (obj(node.style).feed !== undefined) return configuredFeed(node);
	const generated = node.generatedChildren;
	if (!generated || !Array.isArray(node.inputs)) return;
	const binding = obj(generated.binding);
	const source = obj(node.inputs.find((input) => input?.name === generated.input)?.source);
	const n = generated.maxItems;
	let kind: FeedSource['kind'];
	if (source.$type === 'page.atmo.source#repoRecords' && !source.repo) {
		if (
			source.collection === DOCUMENT &&
			binding.$type === 'page.atmo.binding#documents' &&
			(n || binding.itemPage || binding.publication || !source.limit)
		)
			kind = 'blog';
		else if (source.collection === EVENT && binding.$type === 'page.atmo.binding#records' && n)
			kind = 'events';
		else return;
	} else {
		const params = obj(source.params);
		const target = obj(source.target);
		if (
			source.$type !== 'page.atmo.source#query' ||
			target.$type !== 'page.atmo.source#endpoint' ||
			typeof target.uri !== 'string' ||
			target.uri.replace(/\/$/, '') !== 'https://public.api.bsky.app' ||
			source.method !== 'app.bsky.feed.getAuthorFeed' ||
			binding.$type !== 'page.atmo.binding#items' ||
			binding.path !== 'feed' ||
			obj(params.actor).$type !== 'page.atmo.source#ownerDid' ||
			params.filter !== 'posts_no_replies' ||
			!n ||
			params.limit !== n
		)
			return;
		kind = 'posts';
	}
	try {
		const source = sourceOf({ kind, count: n ?? 5, publication: binding.publication });
		return { sources: [source], count: source.count };
	} catch {
		return;
	}
}

/** Only these native inputs may be resolved for a composition, never a caller-provided endpoint. */
export function feedList(source: FeedSource, view?: string, itemPage?: string) {
	const { kind, count, publication, url } = source;
	switch (kind) {
		case 'posts':
			return listNode(
				authorFeed(
					source.authorDid ?? OWNER,
					count,
					source.mediaOnly === true ? 'posts_with_media' : 'posts_no_replies'
				),
				itemsBinding('feed', view ?? 'post'),
				count
			);
		case 'rss':
			return listNode(
				query(RSS, { url, limit: count }, TOOLS_ATMO),
				itemsBinding('items', view),
				count
			);
		case 'events':
			return listNode(repoRecords(EVENT, 100), recordsBinding('upcoming'), count);
		case 'blog': {
			const input = repoRecords(DOCUMENT, 100);
			if (publication)
				Object.assign(input.source, { repo: parseCanonicalResourceUri(publication).repo });
			return listNode(
				input,
				{ $type: 'page.atmo.binding#documents', publication, itemPage, view },
				count
			);
		}
	}
}

/** Keep extensions, but not fields from the previous source or binding variant. */
function extensions(value: unknown, fields: string[]) {
	const rest = { ...obj(value) };
	for (const field of fields) delete rest[field];
	return rest;
}

/** Keep one ordinary list as the fallback for readers without composition support. */
export function withFeed(node: PageNode, feed: Feed): PageNode {
	const normalized = validateFeed(feed);
	const previous = configuredFeed(node);
	const style = { ...node.style, feed: { ...obj(obj(node.style).feed), ...normalized } };
	// Appearance edits must not regenerate an existing fallback or lose nested extensions.
	if (
		previous &&
		previous.count === normalized.count &&
		JSON.stringify(previous.sources) === JSON.stringify(normalized.sources)
	)
		return { ...node, style } as PageNode;
	const primary = normalized.sources[0];
	const generated = node.generatedChildren;
	const binding = obj(generated?.binding);
	const view = binding.view === 'compact' || binding.view === 'card' ? binding.view : undefined;
	const itemPage =
		binding.$type === 'page.atmo.binding#documents' &&
		binding.publication === primary.publication &&
		typeof binding.itemPage === 'string'
			? binding.itemPage
			: undefined;
	const native = feedList(
		{ ...primary, count: Math.min(primary.count, normalized.count) },
		view,
		itemPage
	);
	const name = generated?.input || 'main';
	const inputs = [...(node.inputs ?? [])];
	const index = inputs.findIndex((input) => input.name === name);
	const input = {
		...inputs[index],
		name,
		source: {
			...extensions(inputs[index]?.source, [
				'collection',
				'repo',
				'order',
				'limit',
				'method',
				'params',
				'target'
			]),
			...native.inputs![0].source
		},
		freshness: inputs[index]?.freshness ?? { maxAge: 300 }
	};
	if (index < 0) inputs.push(input);
	else inputs[index] = input;
	if (inputs.length > 8) throw new Error('This list has too many inputs.');
	return {
		...node,
		inputs,
		generatedChildren: {
			...generated,
			...native.generatedChildren!,
			input: name,
			binding: {
				...extensions(binding, ['publication', 'itemPage', 'view', 'path']),
				...native.generatedChildren!.binding
			}
		},
		style
	} as PageNode;
}
