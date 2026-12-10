/**
 * A list section (`preset: list`): records or posts from a source, as generated children. The
 * editor offers three sources and three views; a list with any other source is shown as published
 * and kept as stored. Changing the source writes `inputs` and `generatedChildren` anew; the count
 * and the view change only their own fields. Pure.
 */
import type { AnyNode } from '#lib/page/bridge/item.ts';

type Data = Record<string, unknown>;

const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const BSKY = 'https://public.api.bsky.app';
const OWNER = { $type: 'page.atmo.source#ownerDid' };
const DOCUMENT = 'site.standard.document';
const EVENT = 'community.lexicon.calendar.event';

export const SOURCES = [
	{ value: 'posts', label: 'Bluesky posts' },
	{ value: 'blog', label: 'Blog posts' },
	{ value: 'events', label: 'Events' }
] as const;
export type Source = (typeof SOURCES)[number]['value'];

/** `list` is the renderer's default (no hint); `card` and `compact` are binding view hints. */
export const VIEWS = [
	{ value: 'list', label: 'List' },
	{ value: 'card', label: 'Cards' },
	{ value: 'compact', label: 'Compact' }
] as const;
export type View = (typeof VIEWS)[number]['value'];

export const COUNTS = [3, 5, 10, 20] as const;

export interface ListState {
	source: Source | null;
	/** Undefined: as many as the source gives. */
	count?: number;
	view: View;
}

function input(node: AnyNode): Data | undefined {
	const name = obj(node.generatedChildren).input;
	const inputs = Array.isArray(node.inputs) ? (node.inputs as Data[]) : [];
	return inputs.find((entry) => entry.name === name);
}

export function sourceOf(node: AnyNode): Source | null {
	const source = obj(input(node)?.source);
	const binding = obj(obj(node.generatedChildren).binding);
	if (source.$type === 'page.atmo.source#query') {
		const params = obj(source.params);
		return String(obj(source.target).uri ?? '').replace(/\/$/, '') === BSKY &&
			source.method === 'app.bsky.feed.getAuthorFeed' &&
			binding.$type === 'page.atmo.binding#items' &&
			binding.path === 'feed' &&
			obj(params.actor).$type === OWNER.$type
			? 'posts'
			: null;
	}
	if (source.$type !== 'page.atmo.source#repoRecords' || source.repo) return null;
	if (source.collection === DOCUMENT && binding.$type === 'page.atmo.binding#documents') {
		return 'blog';
	}
	if (source.collection === EVENT && binding.$type === 'page.atmo.binding#records') {
		return 'events';
	}
	return null;
}

export function readList(node: AnyNode): ListState {
	const generated = obj(node.generatedChildren);
	const view = obj(generated.binding).view;
	const count = generated.maxItems;
	return {
		source: sourceOf(node),
		count: typeof count === 'number' ? count : undefined,
		view: view === 'card' || view === 'compact' ? view : 'list'
	};
}

/**
 * Whether a view can be picked. Only blog posts look different per view; Bluesky posts are drawn
 * as posts whatever the view says, and an event list's view says `upcoming`.
 */
export const hasViews = (source: Source | null) => source === 'blog';

function bindingView(source: Source, view: View): string | undefined {
	if (source === 'events') return 'upcoming';
	if (view !== 'list') return view;
	return source === 'posts' ? 'post' : undefined;
}

export interface ListContext {
	did: string;
	/** `site.publication`: a blog list shows only the documents of this site's publication. */
	publication?: string;
}

/**
 * Writes the list's source. The count stays, or 5 for a new list: a list always has a count, so
 * the renderer shows it as a list rather than as one of the older cards.
 */
export function setSource(node: AnyNode, source: Source, ctx: ListContext): void {
	const before = readList(node);
	const count = before.count ?? 5;
	const view = before.view;
	const generated = obj(node.generatedChildren);
	const binding = obj(generated.binding);
	const compact = (data: Data) => {
		for (const key of Object.keys(data)) if (data[key] === undefined) delete data[key];
		return data;
	};
	let entry: Data;
	let nextBinding: Data;
	switch (source) {
		case 'posts':
			entry = {
				$type: 'page.atmo.source#query',
				target: { $type: 'page.atmo.source#endpoint', uri: BSKY },
				method: 'app.bsky.feed.getAuthorFeed',
				params: { actor: OWNER, filter: 'posts_no_replies', limit: count }
			};
			nextBinding = { $type: 'page.atmo.binding#items', path: 'feed' };
			break;
		case 'blog':
			entry = { $type: 'page.atmo.source#repoRecords', collection: DOCUMENT };
			nextBinding = compact({
				$type: 'page.atmo.binding#documents',
				publication: ctx.publication,
				// The item page (multipage) stays when the list was a blog list already.
				itemPage: before.source === 'blog' ? binding.itemPage : undefined
			});
			break;
		case 'events':
			entry = { $type: 'page.atmo.source#repoRecords', collection: EVENT, limit: 100 };
			nextBinding = { $type: 'page.atmo.binding#records' };
			break;
	}
	const name = typeof generated.input === 'string' && generated.input ? generated.input : 'main';
	const others = (Array.isArray(node.inputs) ? (node.inputs as Data[]) : []).filter(
		(other) => other.name !== name
	);
	node.inputs = [...others, { name, source: entry, freshness: { maxAge: 300 } }];
	const view$ = bindingView(source, view);
	node.generatedChildren = compact({
		...generated,
		input: name,
		binding: compact({ ...nextBinding, view: view$ }),
		maxItems: count
	});
	// A fallback for renderers that do not read sources: the profile, for posts.
	if (source === 'posts') {
		node.fallback = { title: 'Posts on Bluesky', uri: `https://bsky.app/profile/${ctx.did}` };
	} else if (before.source === 'posts' || before.source === null) {
		delete node.fallback;
	}
}

export function setCount(node: AnyNode, count: number): void {
	const generated = obj(node.generatedChildren);
	node.generatedChildren = { ...generated, maxItems: count };
	// A query asks for as many as are shown; record lists read more and keep what matches.
	const entry = input(node);
	const source = obj(entry?.source);
	if (entry && source.$type === 'page.atmo.source#query') {
		entry.source = { ...source, params: { ...obj(source.params), limit: count } };
	}
}

export function setView(node: AnyNode, view: View): void {
	const source = sourceOf(node);
	if (!source || source === 'events') return;
	const generated = obj(node.generatedChildren);
	const binding = { ...obj(generated.binding) };
	const value = bindingView(source, view);
	if (value) binding.view = value;
	else delete binding.view;
	node.generatedChildren = { ...generated, binding };
}
