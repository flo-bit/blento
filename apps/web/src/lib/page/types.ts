/**
 * What the `page.atmo` renderer receives: one page of one site, already routed, with every
 * network read done on the server. Plain data, so it survives the server → client hop.
 */
import type { SectionLook } from './section-look.ts';
import type { SectionKind } from './sections.ts';
import type { SocialGroup } from './social.ts';
import type { PostView } from '@atcute/bluesky/types/app/feed/defs';

/** The legacy card shape (`app.blento.card`) that the existing card components draw. */
export type Item = {
	id: string;

	w: number;
	h: number;
	x: number;
	y: number;

	mobileW: number;
	mobileH: number;
	mobileX: number;
	mobileY: number;

	cardType: string;

	color?: string;

	cardData: any;

	updatedAt?: string;

	version?: number;

	page?: string;

	sectionId?: string;

	rotation?: number;
};

/** One row of a list section. */
export type ListEntry =
	| { kind: 'post'; post: PostView; showLogo?: boolean }
	| {
			kind: 'link';
			href: string;
			/** A page of this site: navigated in place, not in a new tab. */
			internal?: boolean;
			title: string;
			description?: string;
			date?: string;
			image?: string;
	  };

/** Insert upcoming events into a deterministic list at display time. */
export type FeedEvents = {
	limit: number;
	total: number;
	candidates: { index: number; entry: Extract<ListEntry, { kind: 'link' }>; endsAt?: string }[];
};

/** A `site.standard.document` shown on an item page. */
export interface DocumentData {
	title: string;
	description?: string;
	publishedAt?: string;
	/** Rendered and sanitised on the server. */
	html?: string;
	/** Where the document lives, when this renderer cannot show its content. */
	sourceUrl?: string;
	coverImage?: string;
	/** On an item page: the page listing it. */
	back?: { href: string; label: string };
}

/**
 * A leaf, or a list rendered as one unit. `item` is the legacy card shape, so the existing card
 * components render it; `body` says which component draws the inside.
 */
export interface Leaf {
	/** Optional on older stored views. Never resolve an embed to fill these. */
	media?: { title?: string; image?: { cid: string } };
	hidden?: true;
	splitSide?: import('./split.ts').SplitSide;
	frame?: SectionLook;
	type: 'leaf';
	id: string;
	item: Item;
	body:
		| { kind: 'card' }
		| { kind: 'webtile'; pointer: import('@atmo-dev/kit/tiles-data').TilePointer; title: string }
		| { kind: 'social'; group: SocialGroup }
		| { kind: 'image'; src: string; alt: string; invertInDark: boolean; zoom?: boolean }
		| {
				kind: 'list';
				entries: ListEntry[];
				events?: FeedEvents;
				/** The binding's view hint, when it changes how entries look. */
				view?: 'card' | 'compact' | import('./feed.ts').Presentation;
				postCarousel?: { more?: string };
				photoLimit?: number;
				galleryPhotos?: true;
				writing?: boolean;
		  }
		| { kind: 'document'; document: DocumentData | null }
		| { kind: 'fallback'; title: string; description?: string };
	/** Grid rows and columns to span when the parent grid places nodes in array order. */
	span?: { narrow: [number, number]; wide: [number, number] };
	/** Inline CSS for a colour that has no palette name. */
	style?: string;
	width?: 'narrow' | 'full';
}

export interface Profile {
	hidePicture?: boolean;
	type: 'profile';
	imageFrame?: import('./image-frame.ts').ImageFrame;
	id: string;
	position: 'side' | 'top';
}

export interface Grid {
	/** A nested section's stored visibility hint. Only share images read it. */
	hidden?: true;
	frame?: SectionLook;
	type: 'grid';
	sectionKind?: SectionKind;
	id: string;
	label?: string;
	rows: 'square' | 'auto';
	columns: { narrow: number; wide: number };
	/** True when every child has a cell in both arrangements. */
	placed: boolean;
	/** Shown as an endless board (`board.ts`). */
	board?: true;
	/** A Canvas section's stored `style.canvas`, read by `canvas.ts`. */
	canvas?: unknown;
	children: Leaf[];
	width?: 'narrow' | 'full';
}

export interface Flow {
	/** A nested section's stored visibility hint. Only share images read it. */
	hidden?: true;
	frame?: SectionLook;
	type: 'flow';
	options?: Record<string, unknown>;
	sectionKind?: SectionKind;
	id: string;
	label?: string;
	horizontal: boolean;
	wrap: boolean;
	align?: 'start' | 'center' | 'end';
	children: ViewNode[];
	width?: 'narrow' | 'full';
}

export type ViewNode = Leaf | Profile | Grid | Flow;

export interface NavItem {
	label: string;
	href: string;
	external: boolean;
	current: boolean;
}

export interface ThemeView {
	/** The stylesheet from `themeToCss`: the variables on `:root`, light and dark. */
	css: string;
	/** `light` or `dark` when the site fixes its scheme. */
	scheme?: 'light' | 'dark';
	/** `data-preset`, `data-surface`, `data-density` for the site wrapper. */
	attributes: Record<string, string>;
}

export interface AtmoView {
	did: string;
	handle: string;
	/** False: the site has no `page.atmo.site/self` and was converted from legacy records. */
	migrated: boolean;
	/** URL prefix of the site: `/p/<handle>`, or empty on a custom domain or subdomain. */
	base: string;
	title: string;
	description: string;
	icon?: string;
	openGraphImage?: string;
	/** The generated share card (`lib/og`), when there is no uploaded image. */
	shareImage?: string;
	canonical?: string;
	theme: ThemeView;
	navigation: NavItem[];
	header?: import('./header.ts').HeaderLook;
	sections: ViewNode[];
	layoutCode?: string;
	covers?: Record<string, { href: string; title: string }>;
	stickers?: import('./stickers.ts').PlacedSticker[];
	sectionPhotos?: import('./section-photo.ts').SectionPhoto[];
	/** The owner has not added anything yet. */
	empty: boolean;
}
