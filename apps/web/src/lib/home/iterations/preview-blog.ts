/**
 * Blog: Kit's own Posts list and the page its posts open on, under a short introduction. The list
 * reads the owner's `site.standard.document` records, so a site made from it shows their posts and
 * has nothing to take out first. Nobody owns this preview: the articles below stand in for what the
 * server would have read, and are never written into a page or a draft.
 */
import type { PageNode } from '@atmo-dev/kit/page';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import { marked } from 'marked';
import { leafOf } from '#lib/page-editor/bridge.ts';
import { guestData } from '#lib/page-editor/guest.ts';
import type { PageView } from '#lib/page-editor/load.server.ts';
import { readFeed, withFeed } from '#lib/page/feed.ts';
import { sanitize } from '#lib/page/sanitize.ts';
import { withSectionLook } from '#lib/page/section-look.ts';
import type { DocumentData, ListEntry, ViewNode } from '#lib/page/types.ts';
import { block, copy, SITE, type Section } from './preview-content.ts';

type Post = { slug: string; date: string; title: string; description: string; body: string };

/** Newest first, about changes in this repository. Each has the date of the commit it names. */
export const posts: Post[] = [
	{
		// e125828
		slug: 'new-colors-same-page',
		date: '2026-12-15',
		title: 'New colors, same page',
		description: 'Themes now try themselves on your own page, and every palette can be changed.',
		body: `A theme sample only says so much. What you want to know is how *your* page looks in it, with your photo and your too-long headline.

So Design now puts the theme on the page while you browse. The samples fan out at the bottom and the page behind them changes with each one. Nothing is kept until you apply it.

## Three colors to change

A palette opens into an accent, a secondary and a base color. Swap one for a ready-made color, or mix your own in the picker. The other two stay where they were.

Your words, photos and layout are not part of a theme. They stay as they are.`
	},
	{
		// c08fe62
		slug: 'crop-the-view',
		date: '2026-12-13',
		title: 'Crop the view, keep the photo',
		description: 'Reframing a picture no longer means cutting a piece off the original.',
		body: `Drag a photo to move it inside its frame. Pinch or scroll to get closer. It looks like cropping, but the file is never touched.

What the page stores is how to look at it: a shape, a zoom and a position across and down. All of them are whole numbers. Reset puts the first view back, because it never went anywhere.

It also means the same photo can be a wide banner on one page and a square on another. Open it full screen and you still get the whole picture.`
	},
	{
		// f356d83
		slug: 'a-guestbook-made-of-replies',
		date: '2026-01-30',
		title: 'A guestbook made of replies',
		description: 'Leave a note on a page by answering a post.',
		body: `The Guestbook card has no storage of its own. The notes in it are the replies under a Bluesky post.

Pick one of your posts and put the card on your page. Replies to that post show up there as entries.

There is no separate form and no second inbox. People sign with the account they already have, and the conversation can carry on under the post.`
	}
];

export const POSTS = 'preview-posts';
const narrow = { width: 'narrow' } as const;

/** The page as stored: an introduction, a line and the list. */
export const blog = (origin = SITE): Section[] => [
	withSectionLook(
		{
			id: 'preview-intro',
			kind: 'leaf',
			preset: 'text',
			content: {
				$type: 'page.atmo.content#text',
				format: 'markdown',
				text: `## ${copy.name}\n\n${copy.what} Notes from making it.\n\n[${copy.try}](${origin}/edit/try)`
			}
		} as PageNode,
		narrow
	) as Section,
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

/** The address of a post, or without one of the list, in whatever style the address names. */
export function postHref(
	{ pathname, search }: { pathname: string; search: string },
	slug?: string
) {
	const params = new URLSearchParams(search);
	params.delete('post');
	if (slug) params.set('post', slug);
	const query = params.toString();
	return pathname + (query && `?${query}`);
}

/**
 * The articles as entries of a list, and only of the one this layout starts with: all posts of the
 * page's owner. Any other source would show something else, so it gets none.
 */
export function entriesOf(node: PageNode, href: (slug: string) => string): ListEntry[] | undefined {
	const feed = node.id === POSTS ? readFeed(node) : undefined;
	const [source, more] = feed?.sources ?? [];
	if (!feed || more || source.kind !== 'blog' || source.publication) return;
	return posts.slice(0, Math.min(feed.count, source.count)).map((post) => ({
		kind: 'link',
		href: href(post.slug),
		internal: true,
		title: post.title,
		description: post.description,
		date: `${post.date}T12:00:00Z`
	}));
}

/** The page's sections with those entries, as the server fills in a real list. */
export function withPosts(
	sections: ViewNode[],
	stored: PageNode[],
	href: (slug: string) => string
): ViewNode[] {
	return sections.map((section) => {
		const node = stored.find(({ id }) => id === section.id);
		const entries = node && entriesOf(node, href);
		return entries && section.type === 'leaf' && section.body.kind === 'list'
			? { ...section, body: { ...section.body, entries } }
			: section;
	});
}

export const findPost = (slug: string | null) => posts.find((post) => post.slug === slug);

/** What the server would read for the page a post opens on. */
export const documentOf = (post: Post, back: string): DocumentData => ({
	title: post.title,
	description: post.description,
	publishedAt: `${post.date}T12:00:00Z`,
	html: sanitize(marked.parse(post.body, { async: false })),
	back: { href: back, label: copy.name }
});

/**
 * The editor's view of a copy's home page. It is asked again after every change, so the articles
 * leave with the list they belong to and the editor's own notice about live content takes over.
 */
export function blogViews(
	doc: () => PageDocument,
	href: (slug: string) => string
): Record<string, PageView> {
	const home = doc().pages[0].rkey;
	return {
		[home]: {
			data: guestData,
			get atmo() {
				const now = doc();
				const stored = (now.pages.find(({ rkey }) => rkey === home)?.value.sections ??
					[]) as PageNode[];
				const node = stored.find(({ id }) => id === POSTS);
				const leaf = node && entriesOf(node, href) && leafOf(node, now, undefined, undefined);
				return {
					did: guestData.did,
					handle: guestData.handle,
					migrated: false,
					base: '',
					title: copy.name,
					description: '',
					theme: { css: '', attributes: {} },
					navigation: [],
					sections: leaf ? withPosts([leaf], stored, href) : [],
					empty: false
				};
			}
		}
	};
}
