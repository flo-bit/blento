import { isCanonicalResourceUri, parseCanonicalResourceUri } from '@atcute/lexicons/syntax';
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
import { normalizeFeedUrl } from './cards/rss/util.ts';

export type FeedSource = {
	kind: 'blog' | 'events' | 'posts' | 'rss';
	count: number;
	publication?: string;
	url?: string;
};
export type Feed = { sources: FeedSource[]; count: number };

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

function sourceOf(value: unknown): FeedSource {
	const { kind, publication, url, count: limit } = obj(value);
	const n = count(limit, 20);
	if ((kind !== 'blog' && publication !== undefined) || (kind !== 'rss' && url !== undefined))
		throw new Error('Unexpected feed source fields.');
	if (kind === 'events' || kind === 'posts') return { kind, count: n };
	if (kind === 'blog') {
		if (publication === undefined) return { kind, count: n };
		const uri = typeof publication === 'string' ? publication.trim() : '';
		if (
			!isCanonicalResourceUri(uri) ||
			parseCanonicalResourceUri(uri).collection !== 'site.standard.publication'
		)
			throw new Error('Enter a publication URI with a DID.');
		return { kind, count: n, publication: uri };
	}
	if (kind === 'rss') {
		const href =
			typeof url === 'string' && /^https?:\/\/[^/]/i.test(url.trim())
				? normalizeFeedUrl(url)
				: undefined;
		if (href && href.length <= 2048) {
			const parsed = new URL(href);
			parsed.hash = '';
			if (!parsed.username && !parsed.password) return { kind, count: n, url: parsed.href };
		}
		throw new Error('Enter an HTTP or HTTPS feed URL.');
	}
	throw new Error('Unknown feed source.');
}

function validate(value: unknown): Feed {
	const feed = obj(value);
	if (!Array.isArray(feed.sources) || !feed.sources.length || feed.sources.length > 8)
		throw new Error('Choose between 1 and 8 sources.');
	const sources = Array.from(feed.sources, sourceOf);
	const keys = sources.map((s) => s.publication ?? s.url ?? s.kind);
	if (new Set(keys).size !== sources.length) throw new Error('Choose each source only once.');
	return { sources, count: count(feed.count, 50) };
}

/** A composition is opt-in. Never reinterpret a legacy card just because its input looks familiar. */
export function configuredFeed(node: PageNode): Feed | undefined {
	const feed = obj(node.style).feed;
	if (!node.generatedChildren || !feed) return;
	try {
		return validate(feed);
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
			return listNode(authorFeed(OWNER, count), itemsBinding('feed', view ?? 'post'), count);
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
	const normalized = validate(feed);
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
		style: { ...node.style, feed: { ...obj(obj(node.style).feed), ...normalized } }
	} as PageNode;
}
