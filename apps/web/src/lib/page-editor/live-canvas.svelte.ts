import type { PageNode } from '@atmo-dev/kit/page';
import { emptyFeed } from './feed-status.ts';
import type { Leaf } from '../page/types.ts';
import { bindingView, readFeed, feedTitle, type Feed } from '../page/feed.ts';

type Request = [id: string, feed: Feed, compact: boolean];
// A presentation isn't part of a request. Apply it when drawing the resolved body,
// including on Undo, instead of replacing server-resolved event windows and links.
export function liveSource(node: PageNode) {
	const feed = readFeed(node);
	return feed && { sources: feed.sources, count: feed.count };
}
function lists(nodes: PageNode[]) {
	const requests: Request[] = [];
	function walk(nodes: PageNode[]) {
		for (const node of nodes) {
			if (!node || typeof node.id !== 'string') continue;
			const source = liveSource(node);
			if (source) requests.push([node.id, source, bindingView(node) === 'compact']);
			else if (Array.isArray(node.children)) walk(node.children as PageNode[]);
		}
	}
	walk(nodes);
	return requests;
}

export function liveCanvas(
	owner: string | undefined,
	page: () => string,
	sections: () => PageNode[],
	initial: { rkey: string; value: { sections?: unknown } }[]
) {
	let stored = $state.raw(
		Object.fromEntries(
			initial.map((p) => [p.rkey, Array.isArray(p.value.sections) ? lists(p.value.sections) : []])
		)
	);
	const requests = $derived.by(() => {
		const known = Object.hasOwn(stored, page()) ? stored[page()] : [];
		const pending = lists(sections()).filter(([id, feed, compact]) =>
			owner
				? !known.some(
						([key, old, short]) =>
							id === key && compact === short && JSON.stringify(old) === JSON.stringify(feed)
					)
				: feed.sources.some((s) => s.url || s.authorDid || s.publication || s.pins?.length)
		);
		return pending.length ? JSON.stringify([page(), pending]) : '';
	});
	let results = $state.raw<Record<string, Leaf['body']>>({});
	let active = $state('');
	$effect(() => {
		const key = requests;
		active = key;
		if (!key) {
			results = {};
			return;
		}
		const [, pending]: [string, Request[]] = JSON.parse(key);
		const controller = new AbortController();
		function fallback(feed: Feed, description: string): Leaf['body'] {
			return { kind: 'fallback', title: feedTitle(feed), description };
		}
		results = Object.fromEntries(
			pending.map(([id, feed]) => [id, fallback(feed, 'Loading preview…')])
		);
		void import('./live.ts')
			.then(async ({ previewSession }) => {
				const load = previewSession(owner, controller.signal);
				for (const [id, feed, compact] of pending) {
					if (controller.signal.aborted) return;
					let body: Leaf['body'];
					try {
						const result = await load(feed, compact);
						body = result.entries.length
							? { kind: 'list', entries: result.entries }
							: fallback(
									feed,
									result.state === 'failed'
										? 'Preview unavailable.'
										: result.state === 'partial'
											? 'Your own content appears after sign-in.'
											: emptyFeed
								);
					} catch {
						body = fallback(feed, 'Preview unavailable.');
					}
					if (controller.signal.aborted) return;
					results = { ...results, [id]: body };
				}
			})
			.catch(() => {
				if (!controller.signal.aborted)
					results = Object.fromEntries(
						pending.map(([id, feed]) => [id, fallback(feed, 'Preview unavailable.')])
					);
			});
		return () => controller.abort();
	});
	return {
		get: (id: string) =>
			active === requests && Object.hasOwn(results, id) ? results[id] : undefined,
		refreshed: () => {
			stored = { ...stored, [page()]: lists(sections()) };
		}
	};
}
