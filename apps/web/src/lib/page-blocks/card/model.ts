import type { BlockOptions } from '#lib/page/blocks.ts';
import type { Leaf } from '#lib/page/types.ts';

// The height names are the Hero's, so layout links and other readers share one vocabulary.
export const heights = {
	compact: 'Compact',
	regular: 'Medium',
	tall: 'Large',
	viewport: 'Full screen'
} as const;
export type Height = keyof typeof heights;
export const MIN_HEIGHT = 120;
export const MAX_HEIGHT = 1600;

/** Untrusted options. Anything invalid reads as the natural, framed default. */
export function appearance(options: BlockOptions) {
	const px = options.heightPx;
	const custom =
		typeof px === 'number' && Number.isInteger(px) && px >= MIN_HEIGHT && px <= MAX_HEIGHT
			? px
			: undefined;
	const preset = Object.keys(heights).find((key) => key === options.height) as Height | undefined;
	return {
		height: custom ? ('custom' as const) : preset,
		custom,
		frame:
			options.frame === 'clear' || options.frame === 'bleed' ? options.frame : ('card' as const),
		/** Where a content-sized card sits in a taller section. */
		align:
			options.align === 'start' || options.align === 'end' ? options.align : ('center' as const)
	};
}

// These read better at their own height: a heading, a button, a row of icons.
const natural = new Set(['section', 'button', 'bigsocial']);
// Their Looks are drawn by the sized card view. Without one they stay content-sized.
const byLook = new Set(['text', 'clock', 'countdown', 'link', 'vcard']);

/** A sized box drawn like a grid card (with its Looks), or a content-sized row. */
export function boxedType(type: string, look: boolean, sized: boolean) {
	if (natural.has(type)) return false;
	if (byLook.has(type)) return look;
	// A photo keeps its own shape until the section asks for a height.
	return type !== 'image' || sized;
}
export function boxed(leaf: Leaf, sized: boolean): boolean {
	const kind = leaf.body.kind;
	if (kind !== 'card' && kind !== 'image' && kind !== 'webtile') return false;
	return boxedType(leaf.item.cardType, !!leaf.item.cardData?.look, sized);
}

/** Lists keep their original content-sized rows (even with saved Looks),
 * including Grain albums and the 4:3 WebTile. Other cards use the standalone frame. */
export function listBox(type: string) {
	return type !== 'grain-gallery' && type !== 'webtile' && boxedType(type, false, false);
}

export function framedRow(leaf: Leaf) {
	// Drawings have an image body too, but do not use the natural photo row.
	return (leaf.body.kind === 'card' || leaf.body.kind === 'image') && listBox(leaf.item.cardType);
}

// Width / height of a sized card without a chosen height: [wide, phone].
const video = [1.7778, 1.7778];
const player = [2.4, 0.9];
const feed = [1.7778, 0.75];
const shapes: Record<string, number[]> = {
	youtubeVideo: video,
	video,
	livestreamEmbed: video,
	latestLivestream: video,
	blueskyMedia: video,
	gif: video,
	draw: [1.7778, 1],
	webtile: [1.7778, 1.3333],
	mapLocation: [2.3333, 1.25],
	link: [3, 1.6],
	vcard: [3, 1.25],
	text: [3, 1.25],
	clock: [3, 1.6],
	countdown: [3, 1.6],
	'fluid-text': [3, 2],
	'plyr-fm': [4, 2],
	'spotify-list-embed': player,
	'apple-music-embed': player,
	'bandcamp-embed': player,
	'soundcloud-embed': player,
	'plyr-fm-collection': player,
	guestbook: feed,
	blueskyFeed: feed,
	rssFeed: feed,
	blueskyPost: [2, 1],
	pinnedPost: [2, 1],
	latestPost: [2, 1],
	event: [2, 1],
	recentPopfeedReviews: [2.6667, 1.3333]
};
export function shape(leaf: Leaf) {
	const [wide, phone] = shapes[leaf.item.cardType] ?? [2.4, 1.25];
	return { '--card-shape': wide, '--card-phone-shape': phone };
}
