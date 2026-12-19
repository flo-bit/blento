/** A single page of articles. Only the preview supplies example links; a draft uses the owner's feed. */
import type { PageNode } from '@atmo-dev/kit/page';
import { readFeed, withFeed } from '#lib/page/feed.ts';
import { withSectionLook } from '#lib/page/section-look.ts';
import type { ListEntry, ViewNode } from '#lib/page/types.ts';
import { block, siteOf, words, type Section } from './preview-content.ts';

export const posts = [
	{
		href: 'https://svelte.dev/blog/svelte-5-is-alive',
		date: '2024-10-22',
		title: 'Svelte 5 is alive',
		description:
			'The Svelte team explains what changed in the rewrite and how to upgrade an existing app.'
	},
	{
		href: 'https://svelte.dev/blog/runes',
		date: '2023-09-20',
		title: 'Introducing runes',
		description: 'Why Svelte moved beyond let to track state outside components.'
	},
	{
		href: 'https://svelte.dev/blog/streaming-snapshots-sveltekit',
		date: '2023-02-21',
		title: 'Streaming, snapshots, and other new features since SvelteKit 1.0',
		description:
			'How to show the first part of a page before the rest is ready, then keep your place on the way back.'
	}
];

const POSTS = 'preview-posts';
const narrow = { width: 'narrow' } as const;
const notebook = siteOf('blog');

export const blog = (): Section[] => [
	block(
		'intro',
		'hero',
		[words('blog-title', notebook.name), words('blog-description', notebook.description)],
		{ height: 'compact', tone: 'clear', position: 4 },
		{ width: 'normal', space: 'compact' }
	),
	block('line', 'divider', [], { accent: true }, { ...narrow, space: 'flush' }),
	withSectionLook(
		withFeed(
			{
				id: POSTS,
				kind: 'container',
				preset: 'list',
				layout: { $type: 'page.atmo.layout#flow' }
			} as PageNode,
			{ sources: [{ kind: 'blog', count: 5 }], count: 5 }
		),
		narrow
	) as Section
];

export function entriesOf(node: PageNode): ListEntry[] | undefined {
	const feed = node.id === POSTS ? readFeed(node) : undefined;
	const [source, more] = feed?.sources ?? [];
	if (!feed || more || source.kind !== 'blog' || source.publication) return;
	return posts.slice(0, Math.min(feed.count, source.count)).map((post) => ({
		kind: 'link',
		...post,
		date: `${post.date}T12:00:00Z`
	}));
}

export function withPosts(sections: ViewNode[], stored: PageNode[]): ViewNode[] {
	return sections.map((section) => {
		const node = stored.find(({ id }) => id === section.id);
		const entries = node && entriesOf(node);
		return entries && section.type === 'leaf' && section.body.kind === 'list'
			? { ...section, body: { ...section.body, entries } }
			: section;
	});
}
