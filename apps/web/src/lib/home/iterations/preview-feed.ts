import type { PostView } from '@atcute/bluesky/types/app/feed/defs';
import type { PageNode } from '@atmo-dev/kit/page';
import { feedList, readFeed, withFeed } from '#lib/page/feed.ts';
import { withSectionLook } from '#lib/page/section-look.ts';
import type { ListEntry, ViewNode } from '#lib/page/types.ts';
import { siteOf, type Section } from './preview-content.ts';

const stream = 'preview-stream';
const byline = siteOf('feed');
const column = { width: 'narrow' } as const;

/** A regular editable introduction and one native page-owner list. */
export const feed = (): Section[] => [
	withSectionLook(
		{
			id: 'preview-byline',
			kind: 'leaf',
			preset: 'text',
			content: {
				$type: 'page.atmo.content#text',
				format: 'markdown',
				text: `# ${byline.name}\n\n${byline.description}`
			}
		} as PageNode,
		{ ...column, surface: 'wash', corners: 'square', headingTracking: 'tight' }
	) as Section,
	withSectionLook(
		withFeed(
			{
				id: stream,
				kind: 'container',
				preset: 'list',
				layout: { $type: 'page.atmo.layout#flow' }
			} as PageNode,
			{ sources: [{ kind: 'posts', count: 3 }], count: 3 }
		),
		{ ...column, space: 'compact' }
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
export function samplePosts(node: PageNode): ListEntry[] | undefined {
	if (node.id !== stream || node.inputs?.length !== 1) return;
	const config = readFeed(node);
	if (!config || config.sources.length !== 1) return;
	const [source] = config.sources;
	if (
		source.kind !== 'posts' ||
		Object.keys(source).length !== (source.originalsOnly === true ? 3 : 2)
	)
		return;
	const count = Math.min(config.count, source.count);
	const native = feedList({ kind: 'posts', count });
	if (
		node.inputs[0].name !== node.generatedChildren?.input ||
		JSON.stringify(node.inputs[0].source) !== JSON.stringify(native.inputs![0].source) ||
		JSON.stringify(node.generatedChildren) !== JSON.stringify(native.generatedChildren)
	)
		return;
	return posts.slice(0, count).map((post) => ({ kind: 'post', post, showLogo: true }));
}

export function withUpdates(sections: ViewNode[], stored: PageNode[]): ViewNode[] {
	const node = stored.find(({ id }) => id === stream);
	const entries = node && samplePosts(node);
	return entries
		? sections.map((section) =>
				section.id === stream && section.type === 'leaf' && section.body.kind === 'list'
					? { ...section, body: { ...section.body, entries } }
					: section
			)
		: sections;
}
