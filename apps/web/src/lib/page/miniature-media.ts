/** The opening window of a static Gallery or Carousel. Like the page, use the
 * actual downloaded picture's aspect unless the owner chose a different frame. */
import { justified, preferences } from './media-layout.ts';
import { imageRatios, isCentered } from './image-frame.ts';
import { miniCard, type MiniCard } from './cards/miniature.ts';
import type { Box } from './miniature.ts';
import type { SectionLook } from './section-look.ts';
import type { Leaf } from './types.ts';

type Kind = 'gallery' | 'carousel';
export type MiniMedia = {
	kind: Kind;
	phone: boolean;
	cards: MiniCard[];
	layout: ReturnType<typeof preferences>['layout'] | 'carousel';
	columns: number;
	gap: number;
	ratio: number;
	rounded?: boolean;
	size: number;
};

export function mediaSection(
	kind: Kind,
	items: (Leaf | null)[],
	options: Record<string, unknown>,
	look: SectionLook,
	phone: boolean
): MiniMedia | undefined {
	const prefs = preferences(options);
	const gallery = kind === 'gallery';
	const cards: MiniCard[] = [];
	for (const leaf of items) {
		if (!leaf) return;
		const card = miniCard(leaf);
		// Don't substitute unrelated photos for a connected album or a missing lead.
		if (card.kind === 'photo') {
			if (!card.image) return;
			if (gallery) {
				card.surface = 'transparent';
				card.caption = prefs.captions ? card.label : '';
				card.label = '';
				if (prefs.layout === 'Slideshow' && isCentered(card.frame)) card.contain = true;
			}
		} else if (gallery || card.kind === 'fallback' || card.kind === 'drawing') return;
		cards.push(card);
	}
	const photos = new Set(cards.flatMap((c) => ('image' in c && c.image ? [c.image.cid] : [])));
	if (photos.size < 2) return;
	const layout = gallery ? prefs.layout : 'carousel';
	const size = { Small: 0, Medium: 1, Large: 2 }[prefs.size];
	return {
		kind,
		phone,
		cards,
		layout,
		columns: Math.min(prefs.columns, phone ? 2 : 6),
		gap:
			(gallery ? prefs.gapPx : undefined) ??
			{ None: 0, Small: 8, Medium: 16, Large: 24 }[prefs.gap],
		ratio: prefs.frameHeight
			? 100 / prefs.frameHeight
			: { Square: 1, Portrait: 0.8, Landscape: 1.5 }[prefs.shape],
		rounded: look.corners ? look.corners === 'round' : gallery ? prefs.rounded : undefined,
		size:
			layout === 'Filmstrip' ? (prefs.stripHeight ?? [138, 220, 340][size]) : [188, 282, 434][size]
	};
}

/** A flow can close up around missing art. A placed grid must never do so. */
export function availableMedia(media: MiniMedia, available: (cid: string) => boolean) {
	const cards: MiniCard[] = [];
	for (const card of media.cards) {
		if ('image' in card && card.image && !available(card.image.cid)) {
			if (card.kind !== 'photo') cards.push({ ...card, image: undefined });
		} else cards.push(card);
	}
	return cards.length && cards.some((c) => 'image' in c && c.image)
		? { ...media, cards }
		: undefined;
}

// CSS multicolumn fills down before going across. Find the shortest height
// that can hold the ordered pictures in at most `columns` unbroken stacks.
function balance(heights: number[], columns: number) {
	let low = Math.max(...heights),
		high = heights.reduce((a, b) => a + b, 0);
	for (let i = 0; i < 16; i++) {
		const limit = (low + high) / 2;
		let y = 0,
			count = 1;
		for (const h of heights) {
			if (y + h > limit) {
				count++;
				y = 0;
			}
			y += h;
		}
		if (count > columns) low = limit;
		else high = limit;
	}
	return high;
}

export function fitMedia(
	media: MiniMedia,
	width: number,
	height: number,
	radius: number,
	natural: (cid: string) => number | undefined
) {
	const { cards, layout, phone } = media;
	const scale = width / (phone ? 358 : 1100);
	const gap = media.gap * scale;
	const columns = Math.min(cards.length, media.columns);
	const tile = (width - gap * (columns - 1)) / columns;
	const aspects = cards.map((c) =>
		c.kind === 'photo' && c.image
			? Math.max(0.35, Math.min(3, imageRatios[c.frame.ratio] || natural(c.image.cid) || 1))
			: 1
	);
	const cells: (Box & { card: MiniCard; radius: number })[] = [];
	const add = (i: number, x: number, y: number, w: number, h: number) => {
		// A sliver of the next row looks like a stray rule, not another print.
		if (x >= width || w <= 0 || h <= 0 || height - y < Math.min(h * 0.18, height * 0.12)) return;
		// Apply the owner's focus to the visible frame, not a tall offscreen
		// cell whose top edge alone might show nothing but sky.
		h = Math.min(h, height - y);
		cells.push({
			card: cards[i],
			x,
			y,
			w,
			h,
			radius: Math.min(
				w / 2,
				h / 2,
				(media.rounded === undefined ? radius : media.rounded ? 12 : 0) * scale
			)
		});
	};
	let x = 0,
		y = 0;
	if (layout === 'carousel' || layout === 'Filmstrip' || layout === 'Slideshow') {
		// A wide frame shows the opening scroll position. In portrait, put
		// the following slides below the lead instead of losing them offscreen.
		const strip = layout === 'Filmstrip';
		const slide = layout === 'Slideshow';
		const minimum = layout === 'carousel' ? (width - gap * (cards.length - 1)) / cards.length : 0;
		let h = slide ? width / 1.55 : Math.min(height, width, Math.max(minimum, media.size * scale));
		if (height > width) {
			h = slide ? h : Math.min(width, height * 0.66);
			add(0, 0, 0, width, h);
			const n = Math.min(cards.length - 1, 3);
			const w = (width - gap * (n - 1)) / Math.max(1, n);
			for (let i = 0; i < n; i++)
				add(i + 1, i * (w + gap), h + gap, w, Math.min(w, height - h - gap));
		} else {
			for (let i = 0; i < cards.length; i++) {
				const w = strip ? Math.min(width * 0.9, h * aspects[i]) : slide ? width : h;
				add(i, x, 0, w, h);
				x += w + gap;
			}
		}
	} else if (layout === 'Masonry') {
		const heights = aspects.map((a) => tile / a + gap);
		const limit = cards.length === columns ? 0 : balance(heights, columns);
		heights.forEach((h, i) => {
			if (i && y + h > limit) {
				x += tile + gap;
				y = 0;
			}
			add(i, x, y, tile, h - gap);
			y += h;
		});
	} else {
		const bases = layout === 'Justified' ? justified(aspects, width, columns, gap) : [];
		let row = 0;
		cards.forEach((_, i) => {
			const w = bases[i] ?? tile;
			const h = w / (bases.length ? aspects[i] : media.ratio);
			if (x + w > width + 0.01) {
				y += row + gap;
				x = 0;
			}
			add(i, x, y, w, h);
			row = h;
			x += w + gap;
		});
	}
	return {
		scale,
		width: Math.min(width, Math.max(...cells.map((c) => c.x + c.w))),
		height: Math.min(height, Math.max(...cells.map((c) => c.y + c.h))),
		cells
	};
}
