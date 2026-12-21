/**
 * A share card: what a link preview of an atmo.page site shows, as plain data. Built from the
 * site's public records only (`read.ts`), drawn by `layouts.ts`. Image fields are references to
 * blobs in the owner's repository, never URLs: the renderer decides where it may read them.
 */
import type { ShareTheme } from './theme.ts';
import type { MiniGrid } from '#lib/page/miniature.ts';

export const LAYOUTS = ['profile', 'bento', 'gallery', 'cover', 'editorial', 'links'] as const;
export type Layout = (typeof LAYOUTS)[number];
/** A Split is an Auto rendering, not another stored choice. */
export type RenderLayout = Layout | 'split';
/** What a site stores: a layout, or `auto` (absent) to follow the page's content. */
export type Choice = Layout | 'auto';
export const isLayout = (value: unknown): value is Layout => LAYOUTS.includes(value as Layout);

/** A blob of the site owner's repository. `avatar`: the profile picture's square crop. */
export type ImageRef = { cid: string; avatar?: boolean };

export type Tile =
	| { kind: 'photo'; image: ImageRef }
	| { kind: 'text'; text: string; heading?: boolean; title?: string }
	| { kind: 'link'; title: string; host: string; image?: ImageRef; platform?: string }
	| { kind: 'social'; platform: string; color?: string }
	| { kind: 'accent'; text: string };

export interface ShareContent {
	/** The site's name. */
	name: string;
	/** A subpage's or article's own title; absent on the home page. */
	title?: string;
	description?: string;
	/** `@handle` or the site's own domain. */
	address?: string;
	avatar?: ImageRef;
	banner?: ImageRef;
	/** Photos on the page, in page order. */
	photos: ImageRef[];
	/** The page's cards worth showing, in page order. */
	tiles: Tile[];
	/** Links on the page, for a link list. */
	links: { title: string; host: string; platform?: string }[];
	/** An item page's document. */
	article?: { cover?: ImageRef; date?: string };
	/** A hero section's photo: the page opens with it. */
	hero?: ImageRef;
	/** How many of `tiles` sit in a grid section (a bento page) rather than a list. */
	gridTiles?: number;
	/** The opening placed Cards section, rather than a synthetic tile arrangement. */
	grid?: MiniGrid;
	media?: import('#lib/page/miniature-media.ts').MiniMedia;
	/** The opening Links or Text section, as its own rows. */
	rows?: import('#lib/page/miniature-rows.ts').MiniRows;
	/** The opening Split sections, side by side or stacked as the page draws them. */
	split?: import('#lib/page/miniature-split.ts').MiniSplit;
}

export interface ShareCard {
	layout: RenderLayout;
	content: ShareContent;
	theme: ShareTheme;
}

/** Whether a layout has enough to work with. */
export function fits(layout: RenderLayout, content: ShareContent): boolean {
	switch (layout) {
		case 'profile':
			return true;
		case 'bento':
			return !!content.grid || content.tiles.length >= 3;
		case 'gallery':
			return !!content.media || content.photos.length >= 2;
		case 'cover':
			return !!(content.article?.cover ?? content.hero ?? content.banner ?? content.photos[0]);
		case 'editorial':
			return true;
		case 'links':
			return (!!content.rows && content.rows.kind !== 'text') || content.links.length >= 2;
		case 'split':
			return !!content.split;
	}
}

/** The automatic choice: what the page is mostly made of. */
export function autoLayout(content: ShareContent): RenderLayout {
	if (content.article) return content.article.cover ? 'cover' : 'editorial';
	if (content.grid) return 'bento';
	if (content.media) return 'gallery';
	if (content.rows) return content.rows.kind === 'text' ? 'editorial' : 'links';
	if (content.split) return 'split';
	if (content.hero) return 'cover';
	const photos = content.photos.length;
	const tiles = content.tiles.length;
	if (photos >= 3 && photos >= tiles * 0.6) return 'gallery';
	if (content.title && photos >= 1) return photos >= 3 ? 'gallery' : 'cover';
	if (content.title) return 'editorial';
	// A page built as a grid of cards: its cards, arranged.
	if ((content.gridTiles ?? 0) >= 4) return 'bento';
	// Mostly a link list: rows read better than tiles.
	if (content.links.length >= 3 && content.links.length >= tiles * 0.6) return 'links';
	if (tiles >= 4) return 'bento';
	if (content.links.length >= 3) return 'links';
	if (photos >= 2) return 'gallery';
	if (!content.avatar && !content.description && photos === 0) return 'editorial';
	return 'profile';
}

/** The stored choice when the content allows it, else the automatic one. */
export function pickLayout(choice: unknown, content: ShareContent): RenderLayout {
	if (isLayout(choice) && fits(choice, content)) return choice;
	const auto = autoLayout(content);
	return fits(auto, content) ? auto : 'profile';
}
