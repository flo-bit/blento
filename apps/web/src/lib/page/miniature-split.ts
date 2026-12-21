/** The opening run of Split sections as static panels: which side the media
 * is on, how wide it is, how it is cropped and what stands next to it. Both
 * arrangements come from the same panels, as on the page: side by side from
 * 36rem, stacked below it. No DOM, image bytes, theme CSS or renderer. */
import { deriveRamp, oklchTo8bit } from '@atmo-dev/kit/page-theme';
import { imageRatios } from './image-frame.ts';
import { miniCard, type MiniCard } from './cards/miniature.ts';
import type { Box } from './miniature.ts';
import { safeHref } from './safe.ts';
import type { SectionLook } from './section-look.ts';
import { blobRef, clean } from './share-content.ts';
import { appearance } from './story-look.ts';
import type { Leaf, ViewNode } from './types.ts';

/** A Split replaced by one ordinary card per side reads as two columns. */
export type MiniSlot = {
	card: MiniCard;
	/** Width over height. Absent: the picture's own shape. */
	ratio?: number;
};
export type MiniCopy = {
	title: string;
	text: string;
	buttons: string[];
	align: 'left' | 'center' | 'right';
	place: 'start' | 'center' | 'end';
};
export type MiniPanel = {
	media?: MiniSlot;
	copy?: MiniCopy;
	/** A card in place of the title, text and buttons. */
	card?: MiniSlot;
	/** The media column's part of a side-by-side row, 0 to 1. */
	share: number;
	right: boolean;
	/** Stacked only: the copy comes before the media. */
	textFirst: boolean;
	tone: 'clear' | 'accent' | 'gradient';
	width?: SectionLook['width'];
	space?: SectionLook['space'];
	corners?: SectionLook['corners'];
	surface?: SectionLook['surface'];
	color?: string;
};
export type MiniSplit = { phone: boolean; panels: MiniPanel[] };

/** A page can be a column of Splits. Later ones only show when there is room. */
const PANELS = 3;
const string = (value: unknown) => (typeof value === 'string' ? value : '');
const isPhoto = (leaf: Leaf) => leaf.item.cardType === 'image' || leaf.body.kind === 'image';
const pictured = (card: MiniCard) => ('image' in card && card.image ? card.image.cid : undefined);

const picture = (leaf: Leaf) =>
	leaf.body.kind === 'card' &&
	leaf.item.cardType === 'image' &&
	!!blobRef(leaf.item.cardData?.image);
const note = (leaf: Leaf) =>
	leaf.body.kind === 'card' && (leaf.item.cardType === 'text' || leaf.item.cardType === 'section');

/** Assign the same slots as story/View.svelte before filtering. A replacement displaces
 * the entire side, and a field we cannot show never promotes the one behind it. */
function splitParts(items: (Leaf | null)[]) {
	if (items.some((item) => !item || item.hidden)) return;
	const leaves = items as Leaf[];
	const media = leaves.find((item) => item.splitSide === 'media');
	const copy = leaves.find((item) => item.splitSide === 'copy');
	const story = leaves.filter((item) => !item.splitSide);
	const photo = media ?? story.find(isPhoto);
	if ((photo && !picture(photo)) || (copy && !picture(copy) && !note(copy))) return;
	const fields = copy
		? []
		: story.filter((item) => !isPhoto(item) && item.item.cardType !== 'button').slice(0, 2);
	const buttons = copy
		? []
		: story.filter(
				({ item }) =>
					item.cardType === 'button' &&
					safeHref(string(item.cardData?.href)) &&
					string(item.cardData?.text).trim()
			);
	return { photo, copy, fields, buttons };
}

/** Generic gallery, tile and link fallbacks must not walk behind either side. */
export function shownSplitLeaves(items: (Leaf | null)[]) {
	const parts = splitParts(items);
	if (!parts) return [];
	const { photo, copy, fields, buttons } = parts;
	return [photo, copy, ...fields.filter(note), ...buttons].filter((item): item is Leaf => !!item);
}

/** The only replacements drawn: an uploaded picture, or a note of plain static words. */
function slot(leaf: Leaf): MiniSlot {
	const card = miniCard(leaf);
	// ListSurface only paints words that were given a colour.
	if (!leaf.item.color && card.kind === 'text') card.surface = 'transparent';
	if (card.kind === 'photo')
		return { card: { ...card, label: '' }, ratio: imageRatios[card.frame.ratio] || undefined };
	return { card };
}

const lead = (slot: MiniSlot | undefined) => slot?.card.kind === 'photo' && !!slot.card.image;

/** One Split, from its direct leaves. null: the section draws nothing.
 * 'unsupported': it draws something a static miniature cannot stand for. */
export function splitPanel(
	items: (Leaf | null)[],
	options: Record<string, unknown>,
	look: SectionLook,
	phone: boolean
): MiniPanel | null | 'unsupported' {
	const o = appearance(options, false);
	const parts = splitParts(items);
	if (!parts) return 'unsupported';
	const { copy: copyCard, photo, fields, buttons } = parts;
	let media: MiniSlot | undefined;
	if (photo?.splitSide) media = slot(photo);
	else if (photo) {
		const card = miniCard(photo);
		if (card.kind !== 'photo') return 'unsupported';
		media = {
			// The panel is the section's own frame, never a card or its label.
			card: {
				...card,
				frame: (phone && o.phoneFrame) || card.frame,
				label: '',
				surface: 'transparent',
				tint: undefined
			},
			ratio: { square: 1, landscape: 4 / 3, portrait: 4 / 5 }[o.shape] ?? 1
		};
	}
	// The page prints these fields as they are stored: never read as Markdown.
	const field = (leaf: Leaf | undefined, limit: number) =>
		leaf && note(leaf) ? clean(string(leaf.item.cardData?.text).slice(0, 1024), limit) : '';
	const copy: MiniCopy = {
		title: field(fields[0], 120),
		text: field(fields[1], 320),
		// Only the words. A button without a destination is not drawn by the page either.
		buttons: buttons
			.slice(0, 3)
			.map(({ item }) => clean(string(item.cardData?.text).slice(0, 256), 32))
			.filter(Boolean),
		align: (['left', 'center', 'right'] as const)[o.position % 3],
		place: (['start', 'center', 'end'] as const)[Math.floor(o.position / 3)]
	};
	const written = !!(copy.title || copy.text || copy.buttons.length);
	if (!media && !copyCard && !written) return null;
	return {
		...(media && { media }),
		...(copyCard ? { card: slot(copyCard) } : written && { copy }),
		share: o.photoWidth
			? o.photoWidth / 100
			: o.proportion === 'small'
				? 1 / 2.6
				: o.proportion === 'large'
					? 1.6 / 2.6
					: 0.5,
		right: o.side === 'right',
		textFirst: o.order === 'text',
		tone: o.tone as MiniPanel['tone'],
		...(look.width && { width: look.width }),
		...(look.space && { space: look.space }),
		...(look.corners && { corners: look.corners }),
		...(look.surface && look.surface !== 'plain' && { surface: look.surface }),
		...(look.surface === 'solid' && look.color && { color: look.color })
	};
}

export type SplitRun = Iterable<{
	leaves: (Leaf | null)[];
	options: Record<string, unknown>;
	look: SectionLook;
}>;

/** `sections` starts at the first Split and yields the following ones on demand, each
 * read once and only up to the last panel that can show. null: this Split is empty,
 * look further. undefined: not a miniature. */
export function openingSplit(sections: SplitRun, phone: boolean): MiniSplit | null | undefined {
	const panels: MiniPanel[] = [];
	const images = new Set<string>();
	for (const { leaves, options, look } of sections) {
		const panel = splitPanel(leaves, options, look, phone);
		if (panel === 'unsupported') break;
		// An empty Split takes no room. Only a leading one lets the caller look further.
		if (!panel) {
			if (panels.length) continue;
			return null;
		}
		// Every panel has to carry a real picture. Words alone belong to the text previews.
		if (!lead(panel.media)) break;
		for (const side of [panel.media, panel.card]) {
			const cid = side && pictured(side.card);
			if (cid) images.add(cid);
		}
		// One bounded batch of owner blobs for either output, with the profile picture.
		if (images.size > 5) break;
		panels.push(panel);
		if (panels.length === PANELS) break;
	}
	return panels.length ? { phone, panels } : undefined;
}

export const viewSplitLeaves = (section: Extract<ViewNode, { type: 'flow' }>) =>
	section.children
		.filter((child) => child.type === 'leaf')
		.map((child) => (child.body.kind !== 'list' && child.body.kind !== 'social' ? child : null));

/** The published view: hidden sections are already gone, hidden leaves are marked. */
export function viewSplit(sections: ViewNode[], from = 0, phone = true) {
	function* run() {
		for (let i = from; i < sections.length; i++) {
			const section = sections[i];
			if (section.type !== 'flow' || section.sectionKind !== 'split') return;
			yield {
				leaves: viewSplitLeaves(section),
				options: section.options ?? {},
				// Older pages keep the width on the section itself.
				look: {
					...section.frame,
					...(section.width === 'narrow' && !section.frame?.width && { width: 'narrow' as const })
				}
			};
		}
	}
	return openingSplit(run(), phone);
}

/** A Split is the page's masthead when it opens with the site's own name and there is no
 * portrait or different introduction it would hide. `title` may carry a page title in front
 * (`Page · Site`), as the published view has it. */
export function isMasthead(
	split: MiniSplit,
	title: string | undefined,
	description?: string,
	portrait = false
) {
	const copy = split.panels[0].copy;
	const same = (a: string | undefined, b: string) =>
		!!a && !!b && clean(a, 320).toLowerCase() === b.toLowerCase();
	if (portrait || !copy || !title) return false;
	if (!same(title, copy.title) && !same(title.split(' · ').pop(), copy.title)) return false;
	return !clean(description, 320) || same(description, copy.text);
}

export const splitImages = (split: MiniSplit) =>
	split.panels.flatMap(({ media, card }) =>
		[media, card].flatMap((side) => {
			const cid = side && pictured(side.card);
			return cid ? [cid] : [];
		})
	);

/** A panel without its picture is no longer that panel: stop before it, and
 * never fill the room with a later one. */
export function availableSplit(split: MiniSplit, available: (cid: string) => boolean) {
	const panels: MiniPanel[] = [];
	for (const panel of split.panels) {
		const cid = panel.media && pictured(panel.media.card);
		if (cid && !available(cid)) break;
		const other = panel.card && pictured(panel.card.card);
		if (other && !available(other)) break;
		panels.push(panel);
	}
	return panels.length ? { ...split, panels } : undefined;
}

export type SplitBox = Box &
	(
		| { kind: 'panel'; radius: number; fill: string; opacity: number }
		| { kind: 'media'; radius: number; card: MiniCard; framed: boolean }
		| {
				kind: 'copy';
				copy: MiniCopy;
				/** The room the copy is placed in: the whole row beside a picture. */
				band: { y: number; h: number };
				/** A role for `copyColors`, or a fixed colour. */
				ink: string;
				title: { size: number; lines: number; width: number };
				text: { size: number; lines: number; width: number };
				/** The labels that fit on one line inside the column, each with its width. */
				pills: { label: string; w: number }[];
				button: number;
				gap: number;
		  }
	);

/** The few theme colours a Split uses. `strong` to `dark`: accent 700, 900, 50 and 950. */
export type SplitTones = {
	ink: string;
	accent: string;
	onAccent: string;
	panel: string;
	strong: string;
	deep: string;
	pale: string;
	dark: string;
};
/** From the accent alone: both outputs already have it, neither has the page's CSS. */
export function splitTones(
	accent: string,
	ink: string,
	onAccent: string,
	panel: string
): SplitTones {
	const [r, g, b] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16) || 0);
	const ramp = deriveRamp({ r, g, b }, 'accent');
	const hex = (step: 50 | 100 | 700 | 900 | 950) => {
		const c = oklchTo8bit(ramp[step]);
		return `#${[c.r, c.g, c.b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
	};
	return {
		ink,
		accent,
		onAccent,
		panel,
		strong: hex(700),
		deep: hex(900),
		pale: hex(100),
		dark: hex(950)
	};
}
export const panelFill = (fill: string, c: SplitTones) =>
	({ accent: c.accent, strong: c.strong, pale: c.pale, panel: c.panel })[fill] ?? fill;
/** View.svelte's `--primary` and `--on-primary` for each tone. */
export function copyColors(ink: string, c: SplitTones) {
	if (ink === 'strong') return { text: '#ffffff', button: '#ffffff', onButton: c.deep };
	if (ink === 'pale') return { text: c.dark, button: c.dark, onButton: '#ffffff' };
	const text = ink === 'accent' ? c.onAccent : ink === 'ink' ? c.ink : ink;
	return ink === 'ink'
		? { text, button: c.strong, onButton: '#ffffff' }
		: { text, button: text, onButton: ink === 'accent' ? c.accent : contrastInk(text) };
}

type Count = (text: string, size: number, width: number, max: number, bold: boolean) => number;
const estimate: Count = (text, size, width, max, bold) =>
	Math.min(
		max,
		Math.max(1, Math.ceil((Array.from(text).length * size * (bold ? 0.6 : 0.52)) / width))
	);
type Measure = (text: string, size: number) => number;
const pillWidth: Measure = (text, size) => Array.from(text).length * size * 0.6;
const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));

/** The section's inner width on the page, in CSS px. Below 576 a Split stacks. */
const reference = (panel: MiniPanel, phone: boolean) =>
	phone ? 358 : { narrow: 496, normal: 816, wide: 1200, full: 1360 }[panel.width ?? 'normal'];

function contrastInk(hex: string) {
	if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#ffffff';
	const [r, g, b] = [1, 3, 5].map((i) => {
		const v = parseInt(hex.slice(i, i + 2), 16) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
}

/** View.svelte's own clamps, so type, gap and columns keep their proportions. */
function row(
	panel: MiniPanel,
	inner: number,
	print: { title: number; text: number },
	cardRadius: number,
	natural: (cid: string) => number | undefined,
	measure: Count,
	label: Measure,
	scale: number
) {
	const count: Count = (value, size, width, max, bold) =>
		measure(value, size * scale, width * scale, max, bold);
	const boxes: SplitBox[] = [];
	const paper: Record<string, [fill: string, opacity: number, ink: string]> = {
		solid: [panel.color ?? '#f6dfbc', 1, contrastInk(panel.color ?? '#f6dfbc')],
		accent: ['accent', 1, 'accent'],
		wash: ['accent', 0.16, 'ink'],
		gradient: ['accent', 0.2, 'ink'],
		glow: ['accent', 0.24, 'ink'],
		dusk: ['#1c1917', 1, '#ffffff']
	};
	const backdrop = panel.surface && paper[panel.surface];
	const bleed = backdrop ? between(12, 0.02 * inner, 24) : 0;
	const pad = panel.tone === 'clear' ? 0 : between(20, 0.04 * inner, 48);
	const gap = between(22.4, 0.05 * inner, 64);
	const width = inner - 2 * pad;
	const side = inner >= 576 && !!panel.media && !!(panel.copy || panel.card);
	const mw = panel.media ? (side ? (width - gap) * panel.share : width) : 0;
	const cw = side ? width - gap - mw : width;
	const inset = ({ card }: MiniSlot) =>
		card.surface === 'transparent' ? { x: 0, y: 0 } : { x: 20, y: 16 };
	const lines = ({ card }: MiniSlot, w: number) =>
		card.kind === 'text'
			? count(card.text, card.heading ? prose * 1.5 : prose, w, card.heading ? 3 : 8, card.heading)
			: 0;
	const tall = (slot: MiniSlot, w: number) => {
		if (slot.card.kind === 'text') {
			const pad = inset(slot);
			const size = slot.card.heading ? prose * 1.5 * 1.2 : prose * 1.5;
			return lines(slot, w - 2 * pad.x) * size + 2 * pad.y;
		}
		const cid = pictured(slot.card);
		const shape = slot.ratio ?? (cid ? natural(cid) : undefined) ?? 4 / 3;
		return w / between(0.35, shape, 3);
	};
	const title = between(32, 0.047 * inner, 76) * print.title;
	const text = between(16, 0.021 * inner, 21.6) * print.text;
	// A note beside a picture is read at the same size as a Split's own text.
	const prose = text;
	const mh = panel.media ? tall(panel.media, mw) : 0;
	const button = 16 * print.text;
	const copyGap = between(13.6, 0.02 * inner, 21.6);
	const copy = panel.copy;
	// `20ch` and `50ch`, with a digit at about half an em.
	const tw = Math.min(cw, title * 11);
	const pw = Math.min(cw, text * 27);
	const titleLines = copy?.title ? count(copy.title, title, tw, 3, true) : 0;
	const textLines = copy?.text ? count(copy.text, text, pw, side ? 7 : 5, false) : 0;
	// The page wraps its buttons. One line of whole pills, chosen before they are aligned.
	const pills: { label: string; w: number }[] = [];
	let used = 0;
	for (const name of copy?.buttons ?? []) {
		const w = Math.min(cw, label(name, button * scale) / scale + button * 2.8);
		if (pills.length && used + button * 0.65 + w > cw) break;
		used += (pills.length ? button * 0.65 : 0) + w;
		pills.push({ label: name, w });
	}
	const heights = [
		titleLines * title * 1.09,
		textLines * text * 1.5,
		pills.length ? button * 3.34 : 0
	].filter(Boolean);
	const ch = panel.card
		? tall(panel.card, cw)
		: heights.reduce((sum, h) => sum + h, 0) + copyGap * Math.max(0, heights.length - 1);
	const fixed = heights.reduce((sum, h) => sum + h, 0) - textLines * text * 1.5;
	const tone =
		panel.tone === 'accent'
			? 'strong'
			: panel.tone === 'gradient'
				? 'pale'
				: (backdrop?.[2] ?? 'ink');
	const corner = panel.corners === 'square' ? 0 : panel.corners === 'round' ? 21.6 : 17.6;
	let height: number;
	let mx = pad,
		my = pad,
		cx = pad,
		cy = pad;
	let band = { y: pad, h: ch };
	let room = textLines;
	if (side) {
		const tallest = Math.max(mh, ch);
		band = { y: pad, h: tallest };
		// A renderer that wraps a little differently may use the spare room.
		if (textLines)
			room = Math.max(
				textLines,
				Math.min(7, Math.floor((tallest - fixed - copyGap * (heights.length - 1)) / (text * 1.5)))
			);
		height = tallest + 2 * pad;
		my += (tallest - mh) / 2;
		const place = copy?.place ?? 'center';
		cy += place === 'start' ? 0 : place === 'end' ? tallest - ch : (tallest - ch) / 2;
		if (panel.right) mx += cw + gap;
		else cx += mw + gap;
	} else {
		const both = mh && ch ? gap : 0;
		height = mh + ch + both + 2 * pad;
		if (panel.textFirst) my += ch + both;
		else cy += mh + both;
		band = { y: cy, h: ch };
	}
	if (backdrop)
		boxes.push({
			kind: 'panel',
			x: -bleed,
			y: 0,
			w: inner + 2 * bleed,
			h: height + 2 * bleed,
			radius: panel.width === 'full' || panel.corners === 'square' ? 0 : 25.6,
			fill: backdrop[0],
			opacity: backdrop[1]
		});
	if (panel.tone !== 'clear')
		boxes.push({
			kind: 'panel',
			x: 0,
			y: bleed,
			w: inner,
			h: height,
			radius: panel.width === 'full' || panel.corners === 'square' ? 0 : 21.6,
			fill: panel.tone === 'accent' ? 'strong' : 'pale',
			opacity: 1
		});
	const place = (slot: MiniSlot, x: number, y: number, w: number, h: number, photo: boolean) => {
		const { card } = slot;
		if (card.kind !== 'text') {
			const framed = card.surface !== 'transparent';
			boxes.push({
				kind: 'media',
				x,
				y,
				w,
				h,
				card,
				framed,
				radius: framed ? cardRadius : photo ? corner : 0
			});
			return;
		}
		const pad = inset(slot);
		if (card.surface !== 'transparent')
			boxes.push({
				kind: 'panel',
				x,
				y,
				w,
				h,
				radius: cardRadius,
				fill: card.tint?.fill ?? (card.surface === 'accent' ? 'accent' : 'panel'),
				opacity: 1
			});
		const rows = lines(slot, w - 2 * pad.x);
		const size = card.heading ? prose * 1.5 : prose;
		boxes.push({
			kind: 'copy',
			x: x + pad.x,
			y: y + pad.y,
			w: w - 2 * pad.x,
			h: h - 2 * pad.y,
			band: { y: y + pad.y, h: h - 2 * pad.y },
			copy: {
				title: card.heading ? card.text : '',
				text: card.heading ? '' : card.text,
				buttons: [],
				align: card.align,
				place: 'start'
			},
			// An opaque card brings its own ink. Only a transparent one reads on what is behind it.
			ink:
				card.tint?.ink ??
				(card.surface === 'accent' ? 'accent' : card.surface === 'base' ? 'ink' : tone),
			title: { size, lines: rows, width: w - 2 * pad.x },
			text: { size, lines: rows, width: w - 2 * pad.x },
			pills: [],
			button: 0,
			gap: 0
		});
	};
	if (panel.media) place(panel.media, mx, my + bleed, mw, mh, true);
	if (panel.card) place(panel.card, cx, cy + bleed, cw, ch, false);
	else if (copy)
		boxes.push({
			kind: 'copy',
			x: cx,
			y: cy + bleed,
			w: cw,
			h: ch,
			copy,
			band: { y: band.y + bleed, h: band.h },
			ink: tone,
			title: { size: title, lines: titleLines, width: tw },
			text: { size: text, lines: room, width: pw },
			pills,
			button,
			gap: copyGap
		});
	// What has to show before a cut-off panel still reads as the next section.
	const peek = side ? height * 0.5 : panel.textFirst ? ch + mh * 0.3 : mh ? mh * 0.12 : height;
	// Each section's own padding, above and below.
	const space =
		panel.space === 'flush'
			? 0
			: panel.space === 'compact'
				? 10
				: panel.space === 'airy'
					? between(40, 0.06 * inner, 96)
					: 26;
	return { inner, height: height + 2 * bleed, peek: peek + bleed, space, boxes };
}

/**
 * Whole panels that fit, at the page's proportions. `clip` (a phone screen)
 * lets the last one run off the bottom edge like the page under the fold;
 * without it the opening panel is scaled to the frame instead.
 */
export function fitSplit(
	split: MiniSplit,
	width: number,
	height: number,
	{
		clip = false,
		print = { title: 1, text: 1 },
		cardRadius = 12,
		natural = () => undefined,
		count = estimate,
		measure = pillWidth
	}: {
		clip?: boolean;
		print?: { title: number; text: number };
		cardRadius?: number;
		natural?: (cid: string) => number | undefined;
		count?: Count;
		/** The width of a button label at a size. */
		measure?: Measure;
	} = {}
) {
	const widths = split.panels.map((panel) => reference(panel, split.phone));
	const base = Math.max(...widths);
	let scale = width / base;
	// Choose the panels before any picture is known, so the images asked for
	// and the images drawn are the same set.
	const guess = split.panels.map((panel, i) =>
		row(panel, widths[i], print, cardRadius, () => undefined, count, measure, scale)
	);
	let shown = 1;
	let total = guess[0].height;
	if (clip && total * scale > height) scale = height / total;
	while (shown < guess.length) {
		const next = guess[shown];
		const seam = guess[shown - 1].space + next.space;
		const room = height / scale - total - seam;
		if (room < (clip ? next.peek : next.height)) break;
		total += seam + next.height;
		shown++;
	}
	const rows = split.panels
		.slice(0, shown)
		.map((panel, i) => row(panel, widths[i], print, cardRadius, natural, count, measure, scale));
	total = rows.reduce((sum, r, i) => sum + r.height + (i ? rows[i - 1].space + r.space : 0), 0);
	// The opening panel is always whole. Only what follows may run under the fold.
	const whole = clip ? rows[0].height : total;
	if (whole * scale > height) {
		scale = height / whole;
		if (clip) {
			rows.length = 1;
			total = whole;
		}
	}
	const boxes: SplitBox[] = [];
	let y = 0;
	for (const [i, r] of rows.entries()) {
		if (i) y += rows[i - 1].space + r.space;
		const x = (base - r.inner) / 2;
		for (const box of r.boxes) {
			const scaled = {
				...box,
				x: (x + box.x) * scale,
				y: (y + box.y) * scale,
				w: box.w * scale,
				h: box.h * scale
			};
			if (scaled.kind === 'copy') {
				scaled.title = { ...scaled.title, size: scaled.title.size * scale };
				scaled.title.width *= scale;
				scaled.text = { ...scaled.text, size: scaled.text.size * scale };
				scaled.text.width *= scale;
				scaled.pills = scaled.pills.map((pill) => ({ ...pill, w: pill.w * scale }));
				scaled.button *= scale;
				scaled.gap *= scale;
				scaled.band = { y: (y + scaled.band.y) * scale, h: scaled.band.h * scale };
			} else scaled.radius = Math.min(scaled.radius * scale, scaled.w / 2, scaled.h / 2);
			boxes.push(scaled);
		}
		y += r.height;
	}
	return {
		scale,
		width: base * scale,
		height: Math.min(height, total * scale),
		clipped: total * scale > height + 0.5,
		boxes
	};
}
