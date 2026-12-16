/** What the preview pages are made of: stored nodes, as the editor's own card kinds write them. */
import type { PageNode } from '@atmo-dev/kit/page';
import type { ItemContext } from '#lib/page/bridge/item.ts';
import { patchBlock, type BlockKind, type BlockOptions } from '#lib/page/blocks.ts';
import { CARD_KINDS } from '#lib/page/bridge/kinds.ts';
import type { ImageFrame } from '#lib/page/image-frame.ts';
import { withSectionLook, type SectionLook } from '#lib/page/section-look.ts';
import { bicycle } from './preview-drawing.ts';
import { media } from './preview-media.ts';

/** Every sentence that appears in more than one layout. */
export const copy = {
	name: 'atmo.page',
	what: 'Free personal websites, edited right on the page.',
	try: 'Try the editor',
	account: 'Publish with your Atmosphere account, the same one you use for Bluesky.',
	live: 'Add your latest Bluesky post, Popfeed reviews or teal.fm plays. They update as you post, watch and listen.'
};

/** Never requested: card views only need an owner to resolve the photos below. */
export const did = 'did:web:atmo.page';
export const SITE = 'https://atmo.page';
export const GITHUB = 'https://github.com/flo-bit/blento';

export type Photo =
	| 'harbor'
	| 'quay'
	| 'fuji'
	| 'toucan'
	| 'beetle'
	| 'shoal'
	| 'shoal-one'
	| 'shoal-turn'
	| 'shoal-offset'
	| 'beetle-half'
	| 'beetle-pair'
	| 'beetle-seam'
	| 'vermilion'
	| 'key'
	| 'ultramarine'
	| 'coast'
	| 'architecture'
	| 'fruit'
	| 'pearCutout'
	| 'city'
	| 'portrait'
	| 'detail'
	| 'orbit'
	| 'headland'
	| 'shallows'
	| 'dunes'
	| 'sunset'
	| 'kitty';

/** The local file behind an image node, in place of the owner's blob on the CDN. */
export function photoUrl(origin: string, link: string) {
	return Object.hasOwn(media, link) ? origin + media[link].src : undefined;
}

/**
 * The profile text, for the preview and its copy alike. Short where cards or rows say the rest. The
 * site's legal links stay outside: this is copied into drafts.
 */
export function description(layout: string) {
	return layout === 'grid' || layout === 'links'
		? `${copy.what}\n\nPublish with your Atmosphere account.`
		: copy.what;
}

export const siteOf = (layout: string) => ({ name: copy.name, description: description(layout) });

/** Blento's profile picture, drawn for this page: a rider in front of the tower on its photo. */
export const avatar = '/home/preview/avatar.webp';

export type Fields = Record<string, unknown>;
export type Section = PageNode & { id: string };

/** What a save would still upload. The renderer shows it from memory, as the editor does. */
export const todo: ItemContext['todo'] = [];

/** A card as the editor writes it. `id` becomes the node's `preview-<id>`. */
export function written(id: string, kind: string, settings: Fields, rest: Fields = {}): Fields {
	const node = `preview-${id}`;
	const parts = CARD_KINDS.get(kind)?.parts?.(settings, { did, page: '', node, todo });
	if (!parts || typeof parts === 'string') throw new Error(parts || `No card kind ${kind}`);
	return {
		id: node,
		kind: 'leaf',
		...parts,
		...rest,
		style: { ...(parts.style as Fields), ...(rest.style as Fields) }
	};
}

/** A photo, optionally with its own crop. */
export const photo = (link: Photo, imageFrame?: ImageFrame) =>
	written(
		link,
		'image',
		{
			image: { $type: 'blob', ref: { $link: link }, mimeType: 'image/webp', size: 0 },
			alt: media[link].alt
		},
		imageFrame && { style: { imageFrame } }
	);

/** A field of a block: its title, its text, or one line of it. */
export const words = (id: string, text: string): Fields => ({
	id: `preview-${id}`,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#text', text }
});

export const button = (id: string, origin: string) =>
	written(id, 'button', { href: `${origin}/edit/try`, text: copy.try });
/** The same button as a card or a row, filled whatever button look the design suggests. */
export const filled = (id: string, origin: string) => ({
	...button(id, origin),
	style: { surface: 'accent', look: 'filled' }
});
export const github = (id: string, kind: 'button' | 'link') =>
	written(id, kind, { href: GITHUB, text: 'GitHub', title: 'GitHub' });

/** The cards used by more than one layout. */
export const cards = {
	statement: written(
		'statement',
		'text',
		{ text: copy.what },
		{ style: { surface: 'accent', look: 'display', verticalAlign: 'center' } }
	),
	live: written(
		'live',
		'text',
		{ text: copy.live, textSize: 1 },
		{ style: { surface: 'base', verticalAlign: 'center' } }
	),
	drawing: written('drawing', 'draw', bicycle),
	video: written('video', 'youtubeVideo', { youtubeId: 'WhWc3b3KhnY', title: 'Spring' })
};

/** With a label the digital face: a label covers part of the others (preview-gaps.md). */
export const clock = (timezone: string, label?: string) =>
	written('clock', 'clock', { timezone }, label ? { label, style: { look: 'auto' } } : {});
export const map = (name: string, lat: string, lon: string, zoom: number) =>
	written('map', 'mapLocation', { lat, lon, name, zoom }, { style: { look: 'watercolor' } });

type Cell = [x: number, y: number, width: number, height: number];
const at = ([x, y, width, height]: Cell) => ({ x, y, width, height });
export const place = (card: Fields, narrow: Cell, wide: Cell): Fields => ({
	...card,
	placement: { $type: 'page.atmo.placement#gridCell', default: at(narrow), wide: at(wide) }
});

function dressed(node: Fields, options?: BlockOptions, look?: SectionLook) {
	const block = options ? patchBlock(node as unknown as PageNode, options) : node;
	return withSectionLook(block as unknown as PageNode, look ?? {}) as Section;
}

/** A Cards section: eight columns of square cells. */
export const grid = (id: string, children: Fields[], look?: SectionLook) =>
	dressed(
		{
			id: `preview-${id}`,
			kind: 'container',
			preset: 'grid',
			layout: {
				$type: 'page.atmo.layout#grid',
				default: { columns: 8 },
				wide: { columns: 8 },
				rows: 'square'
			},
			children
		},
		undefined,
		look
	);

/** Any other section: a vertical flow with the block's options and the section's look. */
export const block = (
	id: string,
	preset: BlockKind | 'links',
	children: Fields[],
	options?: BlockOptions,
	look?: SectionLook
) =>
	dressed(
		{
			id: `preview-${id}`,
			kind: 'container',
			preset,
			layout: { $type: 'page.atmo.layout#flow', direction: 'vertical' },
			children
		},
		options,
		look
	);
