import type { PostView } from '@atcute/bluesky/types/app/feed/defs';
import type { PageNode } from '@atmo-dev/kit/page';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import { leafOf } from '#lib/page-editor/bridge.ts';
import { guestData } from '#lib/page-editor/guest.ts';
import type { PageView } from '#lib/page-editor/load.server.ts';
import { feedList, readFeed, withFeed } from '#lib/page/feed.ts';
import type { ListEntry, ViewNode } from '#lib/page/types.ts';
import { copy, type Section } from './preview-content.ts';

const stream = 'preview-stream';

/** A regular editable introduction and one native page-owner list. */
export const feed = (): Section[] => [
	{
		id: 'preview-byline',
		kind: 'leaf',
		preset: 'text',
		content: {
			$type: 'page.atmo.content#text',
			format: 'markdown',
			text: `# ${copy.name}\n\n${copy.what}`
		}
	} as Section,
	withFeed(
		{
			id: stream,
			kind: 'container',
			preset: 'list',
			layout: { $type: 'page.atmo.layout#flow' }
		} as PageNode,
		{ sources: [{ kind: 'posts', count: 3 }], count: 3 }
	) as Section
];

// Public text-only excerpts from packages/sources/test/recordings/feedPages.json.
// Keep the recorded author, not the owner of the demo page. No remote avatars or embeds.
const author = {
	did: 'did:plc:257wekqxg4hyapkq6k47igmp',
	handle: 'flo-bit.dev',
	displayName: 'flo-bit'
} as const;
function atmoLink(byteStart: number, byteEnd: number) {
	return {
		features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://atmo.social' }],
		index: { byteStart, byteEnd }
	};
}
function mention(byteStart: number, byteEnd: number, did: string) {
	return {
		$type: 'app.bsky.richtext.facet',
		features: [{ $type: 'app.bsky.richtext.facet#mention', did }],
		index: { byteStart, byteEnd }
	};
}
const posts: PostView[] = [
	{
		author,
		uri: `at://${author.did}/app.bsky.feed.post/3n3wd62cnrcwp`,
		cid: 'bafyreih75y6bfmlk6kbk366zwftfhqwbvjx5et7zfh7newfu5lqgufamya',
		indexedAt: '2026-12-05T12:39:20.146Z',
		record: {
			createdAt: '2026-12-05T12:39:19.009Z',
			facets: [atmoLink(82, 101)],
			text: `why i made my own bluesky client? so i can add important stuff like this

(try on https://atmo.social turn 3d on in settings -> content and media)`
		}
	},
	{
		author,
		uri: `at://${author.did}/app.bsky.feed.post/3n3w4zloiny2k`,
		cid: 'bafyreigv3gjued3f5af7vychkqqtndh6fmh32h5t6hqeloohmqnrc6v724',
		indexedAt: '2026-12-05T10:49:28.040Z',
		record: {
			createdAt: '2026-12-05T10:49:26.656Z',
			text: `I'm going to "ATProto Berlin Holiday Meetup".`
		}
	},
	{
		author,
		uri: `at://${author.did}/app.bsky.feed.post/3n3ul33mg522z`,
		cid: 'bafyreigvkqyp2vnvnhyivhsxrcot7qu2tjnzzhw5447puo3wz6d3lza2rq',
		indexedAt: '2026-12-04T19:55:31.350Z',
		record: {
			createdAt: '2026-12-04T19:55:30.173Z',
			facets: [
				mention(90, 100, 'did:plc:fivmz34azxgjafrk6ogns7k5'),
				mention(113, 131, 'did:plc:2uwoih2htodskvgocarwv5eq'),
				mention(141, 154, 'did:plc:e7rftrdyz5e2rw4y6ocszew2'),
				mention(178, 192, 'did:plc:re3ebnp5v7ffagz6rb6xfei4'),
				mention(223, 236, 'did:plc:rbvrr34edl5ddpuwcubjiost'),
				atmoLink(277, 288)
			],
			text: `for todays shipcember, my very own bluesky/atmosphere web client, currently supporting:
- @mu.social mini apps
- @lexicon.community events
- @grain.social images (in profiles)
- @standard.site blog posts and publications
- @stream.place live streams and videos

also its fast

atmo.social`
		}
	}
];

/** Check both the editor composition and the actual Kit query: either can change independently. */
function updates(node: PageNode, section: ViewNode): ViewNode | undefined {
	if (
		node.id !== stream ||
		section.id !== stream ||
		section.type !== 'leaf' ||
		section.body.kind !== 'list' ||
		node.inputs?.length !== 1
	)
		return;
	const config = readFeed(node);
	if (!config || config.sources.length !== 1) return;
	const [source] = config.sources;
	if (source.kind !== 'posts' || Object.keys(source).length !== 2) return;
	const count = Math.min(config.count, source.count);
	const native = feedList({ kind: 'posts', count });
	if (
		node.inputs[0].name !== node.generatedChildren?.input ||
		JSON.stringify(node.inputs[0].source) !== JSON.stringify(native.inputs![0].source) ||
		JSON.stringify(node.generatedChildren) !== JSON.stringify(native.generatedChildren)
	)
		return;
	const entries: ListEntry[] = posts
		.slice(0, count)
		.map((post) => ({ kind: 'post', post, showLogo: true }));
	return { ...section, body: { ...section.body, entries } };
}

export function withUpdates(sections: ViewNode[], stored: PageNode[]): ViewNode[] {
	const node = stored.find(({ id }) => id === stream);
	return node ? sections.map((section) => updates(node, section) ?? section) : sections;
}

/** The editor replaces its source controls with an inert list when given resolved entries.
 * Supply them only in Preview, keeping the native FeedRow available in Simple and Advanced. */
export function feedViews(
	doc: () => PageDocument,
	preview: () => boolean
): Record<string, PageView> {
	const home = doc().pages[0].rkey;
	return {
		[home]: {
			data: guestData,
			get atmo() {
				const now = doc();
				const stored = (now.pages.find(({ rkey }) => rkey === home)?.value.sections ??
					[]) as PageNode[];
				const node = preview() && stored.find(({ id }) => id === stream);
				const leaf = node && leafOf(node, now, undefined, undefined);
				const resolved = leaf && updates(node, leaf);
				return {
					did: guestData.did,
					handle: guestData.handle,
					migrated: false,
					base: '',
					title: copy.name,
					description: '',
					theme: { css: '', attributes: {} },
					navigation: [],
					sections: resolved ? [resolved] : [],
					empty: false
				};
			}
		}
	};
}

export function watchFeedPreview(root: HTMLElement, show: (preview: boolean) => void) {
	const update = () => show(!!root.querySelector('[data-atmo-site="editor"] [data-preview]'));
	const observer = new MutationObserver(update);
	observer.observe(root, { subtree: true, attributeFilter: ['data-preview'] });
	update();
	return () => observer.disconnect();
}
