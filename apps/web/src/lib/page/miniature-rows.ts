/** The opening Links, List or Text section as a compact column of rows. Like
 * the Grid and Gallery miniatures: stored public fields in, positioned marks
 * out. No DOM, renderer, link target, fetched entry or favicon. */
import { imageRatios } from './image-frame.ts';
import { miniCard, type MiniCard } from './cards/miniature.ts';
import { miniParts, type Part } from './cards/miniature-parts.ts';
import { brand, foreground, markColor } from './cards/bigsocial/marks.ts';
import { detectPlatform } from './platforms.ts';
import { clean, plain } from './share-content.ts';
import type { Box } from './miniature.ts';
import type { SectionLook } from './section-look.ts';
import type { Leaf } from './types.ts';

type Align = 'left' | 'center' | 'right';
type Surface = Pick<MiniCard, 'surface' | 'tint'>;
export type Block = { text: string; heading?: 1 | 2 | 3; bullet?: true };
export type MiniRow = Surface &
	(
		| { kind: 'link'; title: string; detail: string; platform?: string }
		| {
				kind: 'button';
				text: string;
				detail: string;
				shape: 'solid' | 'ink' | 'outline' | 'plain' | 'leader' | 'bare';
				pill?: true;
		  }
		| { kind: 'social'; platform: string; hex: string; circle: boolean; title: string }
		| { kind: 'icons'; marks: { platform: string; hex: string }[]; align: Align }
		| { kind: 'heading'; text: string; size: number; align: Align }
		| { kind: 'text'; blocks: Block[]; size: number; align: Align }
		| { kind: 'card'; card: MiniCard; ratio: number }
	);
export type MiniRows = {
	kind: 'links' | 'list' | 'text';
	phone: boolean;
	/** The section's own printed heading, never its outline name. */
	label?: string;
	horizontal?: true;
	wrap?: true;
	align?: 'center' | 'end';
	rounded?: boolean;
	/** A List's configured arrangement. Its entries are live and never copied. */
	view?: string;
	rows: MiniRow[];
	/** Internal: what follows a Text section. Only used when that text is the
	 * masthead the export already prints, and removed by `openingRows`. */
	next?: MiniRows;
};

/** A Grid also has `rows`, as a number of tracks. */
export const isRows = (value: object | undefined): value is MiniRows =>
	!!value && Array.isArray((value as MiniRows).rows);

const words = (value: unknown, limit = 60) =>
	typeof value === 'string' ? clean(plain(value.slice(0, 512)), limit) : '';
const aligned = (value: unknown): Align =>
	value === 'center' || value === 'right' ? value : 'left';

/** Markdown as short printed paragraphs. No markup, images, addresses or HTML. */
export function prose(raw: unknown, limit = 8): Block[] {
	if (typeof raw !== 'string') return [];
	const blocks: Block[] = [];
	const source = raw
		.slice(0, 4000)
		.replace(/^\s*(```|~~~).*$/gm, '')
		.replace(/<[^>\n]{0,200}>/g, '');
	for (const chunk of source.split(/\n\s*\n|\n(?=\s{0,3}(?:#{1,6}\s|[-*+]\s|\d+\.\s))/)) {
		if (blocks.length >= limit) break;
		if (/^[\s*_-]*$/.test(chunk)) continue;
		const head = /^\s{0,3}(#{1,6})\s/.exec(chunk);
		const bullet = /^\s{0,3}(?:[-*+]|\d+\.)\s/.test(chunk);
		const text = clean(plain(chunk), head ? 90 : 320);
		if (!text) continue;
		blocks.push({
			text,
			...(head && { heading: Math.min(3, head[1].length) as 1 | 2 | 3 }),
			...(bullet && { bullet: true as const })
		});
	}
	return blocks;
}

const TEXT_SIZES = [18, 20, 24, 30, 36, 48];
const HEADING_SIZES = [18, 24, 36, 48];
const OUTLINE = ['outline', 'hairline', 'brackets', 'ticket', 'stamp'];
const PLAIN = ['minimal', 'underline', 'editorial', 'marker'];
const LEADER = ['index', 'arrow-row'];
const size = (list: number[], index: unknown, fallback: number) =>
	(typeof index === 'number' && list[index]) || fallback;

/** One row, or null where the static column has to end. */
function rowOf(leaf: Leaf, compact: boolean): MiniRow | null {
	const { item, body } = leaf;
	// A stored view is plain data: never trust its shape beyond what is read here.
	if (!item || !body) return null;
	const data = item.cardData ?? {};
	if (body.kind === 'social') {
		const marks = body.group.links
			.filter((link) => brand(link.platform)?.svg)
			.slice(0, 8)
			.map((link) => ({ platform: link.platform, hex: markColor(link.platform, link.color) }));
		if (!marks.length) return null;
		const { align } = body.group;
		return {
			kind: 'icons',
			surface: 'transparent',
			marks,
			align: align === 'center' ? 'center' : align === 'end' ? 'right' : 'left'
		};
	}
	if (body.kind === 'fallback')
		return {
			kind: 'link',
			surface: 'base',
			title: words(body.title),
			detail: words(body.description, 90)
		};
	if (body.kind !== 'card' && body.kind !== 'image') return null;
	const card = miniCard(leaf);
	const base: Surface = { surface: card.surface, ...(card.tint && { tint: card.tint }) };
	switch (item.cardType) {
		case 'vcard':
		case 'link': {
			const host = words(data.domain, 36).replace(/^www\./i, '');
			const platform =
				item.cardType === 'link' && data.favicon && typeof data.href === 'string'
					? detectPlatform(data.href)
					: undefined;
			return {
				...base,
				kind: 'link',
				title:
					words(data.title) ||
					words(data.displayName) ||
					host ||
					(item.cardType === 'vcard' ? 'Contact' : ''),
				detail: words(data.description, 90),
				...(platform && brand(platform)?.svg && { platform })
			};
		}
		case 'button': {
			const look = typeof data.look === 'string' ? data.look : '';
			return {
				...base,
				kind: 'button',
				text: words(data.text, 48) || 'Link',
				detail: words(data.description, 60),
				shape:
					look === 'filled'
						? 'ink'
						: OUTLINE.includes(look)
							? 'outline'
							: LEADER.includes(look)
								? 'leader'
								: look === 'brackets'
									? 'bare'
									: PLAIN.includes(look)
										? 'plain'
										: 'solid',
				...(look === 'pill' && { pill: true as const })
			};
		}
		case 'bigsocial': {
			if (card.kind !== 'social') return null;
			const look = typeof data.look === 'string' ? data.look : '';
			const identity = look === 'signature' || look === 'profile';
			return {
				...base,
				// Ink and Profile use the card's surface, not the brand colour.
				surface: look === 'ink' || look === 'profile' ? 'base' : 'transparent',
				kind: 'social',
				platform: card.platform,
				hex: card.hex,
				circle: !look || look === 'auto',
				title: identity ? brand(card.platform)?.title || words(data.title || data.label, 32) : ''
			};
		}
		case 'section':
			return {
				...base,
				kind: 'heading',
				text: words(data.text, 90),
				size: size(HEADING_SIZES, data.textSize, 24),
				align: aligned(data.textAlign)
			};
		case 'text':
			return {
				...base,
				kind: 'text',
				blocks: prose(data.text, 4),
				size: Math.min(30, size(TEXT_SIZES, data.textSize, 16)),
				align: aligned(data.textAlign)
			};
	}
	if (card.kind === 'fallback')
		return card.text ? { ...base, kind: 'link', title: card.text, detail: '' } : null;
	const timer = item.cardType === 'clock' || item.cardType === 'countdown';
	const ratio =
		card.kind === 'photo'
			? imageRatios[card.frame.ratio]
			: timer
				? compact
					? 3
					: 4.5
				: (leaf.span?.wide[0] ?? 2) / (leaf.span?.wide[1] ?? 1);
	return { ...base, kind: 'card', card, ratio: Math.max(0, Math.min(6, ratio || 0)) };
}

const empty = (row: MiniRow) =>
	(row.kind === 'link' && !row.title) ||
	(row.kind === 'heading' && !row.text) ||
	(row.kind === 'text' && !row.blocks.length) ||
	(row.kind === 'card' &&
		(row.card.kind === 'drawing' || (row.card.kind === 'photo' && !row.card.image)));

function frame(look: SectionLook, phone: boolean) {
	return {
		phone: phone || look.width === 'narrow',
		...(look.corners && { rounded: look.corners === 'round' })
	};
}

/** A Links section. `null` items are nested sections and live lists, where it ends. */
export function linkRows(
	items: (Leaf | null)[],
	flow: { label?: string; horizontal?: boolean; wrap?: boolean; align?: string },
	look: SectionLook,
	phone: boolean
): MiniRows | undefined {
	const rows: MiniRow[] = [];
	const images = new Set<string>();
	for (const leaf of items) {
		const row = leaf && rowOf(leaf, !!flow.horizontal);
		if (!row || rows.length === 8) break;
		if (row.kind === 'card' && 'image' in row.card && row.card.image) {
			const { cid } = row.card.image;
			if (images.size >= 3 && !images.has(cid)) row.card = { ...row.card, image: undefined };
			else images.add(cid);
		}
		rows.push(row);
	}
	const label = words(flow.label, 60);
	const useful = rows.filter((row) => !empty(row));
	// Two links, or a titled section with one, read as a list. Less is a fragment.
	if (useful.length < (label ? 1 : 2) || useful.length * 2 <= rows.length) return;
	return {
		kind: 'links',
		...frame(look, phone),
		...(label && { label }),
		...(flow.horizontal && { horizontal: true as const }),
		...(flow.horizontal && flow.wrap && { wrap: true as const }),
		...((flow.align === 'center' || flow.align === 'end') && { align: flow.align }),
		rows
	};
}

/** A Text section, from the same leaf the page renders as prose. */
export function textRows(leaf: Leaf, look: SectionLook, phone: boolean): MiniRows | undefined {
	if (leaf.body.kind !== 'card' || leaf.item.cardType !== 'text') return;
	const data = leaf.item.cardData ?? {};
	const blocks = prose(data.text);
	if (!blocks.length) return;
	const card = miniCard(leaf);
	return {
		kind: 'text',
		...frame(look, phone),
		rows: [
			{
				kind: 'text',
				// A Text section is the page's own prose, with no card behind it.
				surface: 'transparent',
				...(card.tint && { tint: card.tint }),
				blocks,
				size: Math.min(30, size(TEXT_SIZES, data.textSize, 16)),
				align: aligned(data.textAlign)
			}
		]
	};
}

const VIEWS = ['card', 'compact', 'list', 'featured', 'grid', 'gallery', 'carousel', 'headlines'];
/** A List section: its heading and arrangement. Entries stay on the live page. */
export function listRows(
	leaf: Leaf,
	view: unknown,
	look: SectionLook,
	phone: boolean
): MiniRows | undefined {
	if (leaf.body.kind !== 'list') return;
	const label = words(leaf.item.cardData?.label, 60);
	return {
		kind: 'list',
		...frame(look, phone),
		...(label && { label }),
		...(typeof view === 'string' && VIEWS.includes(view) && { view }),
		rows: []
	};
}

/** Drop a Text section that only repeats the printed name and description, in
 * favour of the rows directly below it. Any other text stands on its own. */
export function openingRows(
	opening: MiniRows,
	name: string,
	description?: string
): MiniRows | undefined {
	const { next, ...section } = opening;
	if (section.kind !== 'text') return section;
	const row = section.rows[0];
	const printed = [name, description ?? ''].map((value) => words(value, 320).toLowerCase());
	if (row.kind === 'text' && row.blocks.every((b) => printed.includes(b.text.toLowerCase())))
		return next && openingRows(next, name, description);
	return section;
}

export const rowCards = (section: MiniRows) =>
	section.rows.flatMap((row) => (row.kind === 'card' ? [row.card] : []));

/** A missing picture leaves its row in place, like a placed Grid cell. */
export function availableRows(section: MiniRows, available: (cid: string) => boolean): MiniRows {
	return {
		...section,
		rows: section.rows.map((row) =>
			row.kind === 'card' && 'image' in row.card && row.card.image && !available(row.card.image.cid)
				? { ...row, card: { ...row.card, image: undefined } }
				: row
		)
	};
}

// --- Layout ---------------------------------------------------------------------------------

export type RowTheme = {
	paper: string;
	panel: string;
	ink: string;
	accent: string;
	onAccent: string;
	secondary: string;
	dark: boolean;
	scrapbook?: boolean;
};
type Cell = Box & { radius: number; card: MiniCard; parts?: Part[] };
type Made = {
	w: number;
	h: number;
	radius?: number;
	surface: Surface;
	card?: MiniCard;
	parts: Part[];
	/** Text that ran out of room. */
	cut?: boolean;
};

function wrap(text: string, count: number, limit: number) {
	const lines: string[] = [];
	const rest = Array.from(text);
	count = Math.max(2, count);
	while (rest.length && lines.length < limit) {
		const end = rest.length <= count ? rest.length : rest.slice(0, count + 1).lastIndexOf(' ');
		lines.push(
			rest
				.splice(0, end > 0 ? end : count)
				.join('')
				.trim()
		);
		if (rest[0] === ' ') rest.shift();
	}
	if (rest.length && lines.length)
		lines[lines.length - 1] =
			Array.from(lines[lines.length - 1])
				.slice(0, count - 1)
				.join('')
				.trimEnd() + '…';
	return lines;
}

/** Average advance of the card fonts, in em. Slightly wide, so lines never clip. */
const BOLD = 0.6,
	BODY = 0.54;

function pen(theme: RowTheme, surface: Surface) {
	const accent = surface.surface === 'accent';
	const parts: Part[] = [];
	const rect = (fill: string, box: Box, radius = 0, opacity = 1) =>
		parts.push({ kind: 'rect', fill, ...box, radius, opacity });
	const line = (
		text: string,
		px: number,
		cy: number,
		x: number,
		w: number,
		color: string,
		bold = true,
		align: Align = 'left',
		opacity = 1
	) => {
		if (text)
			parts.push({
				kind: 'line',
				text,
				x,
				y: cy - px * 0.6,
				w,
				h: px * 1.2,
				size: px,
				color,
				bold,
				align,
				opacity
			});
	};
	return {
		parts,
		rect,
		line,
		fill: surface.tint?.fill ?? (accent ? theme.accent : theme.panel),
		ink: surface.tint?.ink ?? (accent ? theme.onAccent : theme.ink)
	};
}

/** Printed paragraphs from `top`. Stops with an ellipsis at `bottom`. */
function paragraphs(
	blocks: Block[],
	px: number,
	align: Align,
	x: number,
	w: number,
	top: number,
	bottom: number,
	ink: string,
	line: ReturnType<typeof pen>['line']
) {
	let y = top,
		cut = false;
	for (const [i, block] of blocks.entries()) {
		const scale = block.heading ? [1.9, 1.45, 1.2][block.heading - 1] : 1;
		const fs = px * scale;
		const pitch = fs * (block.heading ? 1.16 : 1.5);
		if (i) y += px * (block.heading ? 0.9 : 0.7);
		const room = Math.floor((bottom - y) / pitch);
		if (room < 1) {
			cut = true;
			break;
		}
		const indent = block.bullet ? fs * 0.9 : 0;
		const rows = wrap(
			block.text,
			Math.floor((w - indent) / (fs * (block.heading ? BOLD : BODY))),
			Math.min(room, block.heading ? 3 : 8)
		);
		if (block.bullet) line('•', fs, y + pitch / 2, x, indent, ink, false, 'left', 0.7);
		for (const row of rows) {
			line(
				row,
				fs,
				y + pitch / 2,
				x + indent,
				w - indent,
				ink,
				!!block.heading,
				align,
				block.heading ? 1 : 0.86
			);
			y += pitch;
		}
		if (rows.at(-1)?.endsWith('…')) {
			cut = true;
			break;
		}
	}
	return { y, cut };
}

/** One row at output scale `s`, as wide as `width` unless it has a shape of its own. */
function make(
	row: MiniRow,
	width: number,
	room: number,
	s: number,
	theme: RowTheme,
	compact: boolean,
	natural: (cid: string) => number | undefined
): Made {
	const { parts, rect, line, fill, ink } = pen(theme, row);
	const painted = row.surface !== 'transparent';
	const padX = 20 * s,
		padY = 16 * s;
	const surface: Surface = row;
	const light = (color: string) => color === '#ffffff' || color === 'white';
	switch (row.kind) {
		case 'link': {
			const mark = row.platform ? 32 * s : 0;
			const x = padX + (mark ? mark + 12 * s : 0);
			// In a horizontal flow a link is only as wide as its words.
			const longest = Math.max(
				Array.from(row.title).length * 16 * BOLD,
				Array.from(row.detail).length * 14 * BODY
			);
			if (compact) width = Math.min(width, x + padX + (longest + 8) * s);
			const w = width - x - padX;
			const title = wrap(row.title, Math.floor(w / (16 * s * BOLD)), 2);
			const detail = row.detail ? wrap(row.detail, Math.floor(w / (14 * s * BODY)), 1) : [];
			const h = padY * 2 + title.length * 22 * s + (detail.length ? 24 * s : 0);
			if (painted) rect(fill, { x: 0, y: 0, w: width, h });
			if (row.platform)
				parts.push({
					kind: 'icon',
					platform: row.platform,
					color:
						light(ink) || (!row.tint && row.surface !== 'accent' && theme.dark)
							? '#ffffff'
							: '#000000',
					x: padX,
					y: (h - mark) / 2,
					w: mark,
					h: mark
				});
			title.forEach((text, i) => line(text, 16 * s, padY + (i + 0.5) * 22 * s, x, w, ink));
			if (detail.length) line(detail[0], 14 * s, h - padY - 10 * s, x, w, ink, false, 'left', 0.72);
			return { w: width, h, surface, parts };
		}
		case 'button': {
			// A row button spans the column, in a horizontal flow too.
			const px = 16 * s;
			const w = width;
			const label = row.shape === 'bare' ? `[ ${row.text} ]` : row.text;
			const text = wrap(label, Math.floor((w - padX * 2) / (px * BOLD)), 1)[0];
			const h = (row.detail ? 66 : 48) * s;
			const cy = row.detail ? h / 2 - 9 * s : h / 2;
			const hair = Math.max(2, 1.5 * s);
			const round = row.pill ? h / 2 : undefined;
			let color = ink;
			if (painted) rect(fill, { x: 0, y: 0, w, h });
			else if (row.shape === 'solid') {
				rect(theme.accent, { x: 0, y: 0, w, h });
				color = theme.onAccent;
			} else if (row.shape === 'ink') {
				rect(theme.ink, { x: 0, y: 0, w, h });
				color = theme.paper;
			} else if (row.shape === 'outline') {
				rect(theme.ink, { x: 0, y: 0, w, h });
				rect(theme.paper, { x: hair, y: hair, w: w - 2 * hair, h: h - 2 * hair });
			} else if (row.shape === 'leader') {
				// The label, a dotted leader and the arrow's place at the far edge.
				const used = (Array.from(text).length * BOLD + 0.8) * px;
				for (let x = used; x < w - px * 1.6; x += hair * 3)
					rect(theme.ink, { x, y: h / 2 + px * 0.2, w: hair, h: hair }, hair / 2, 0.45);
				rect(theme.ink, { x: w - px * 0.9, y: h / 2 - px * 0.3, w: px * 0.6, h: hair });
				rect(theme.ink, { x: w - px * 0.3 - hair, y: h / 2 - px * 0.3, w: hair, h: px * 0.6 });
			} else if (row.shape === 'plain')
				rect(theme.ink, {
					x: (w - Math.min(w, (Array.from(text).length * BOLD + 0.4) * px)) / 2,
					y: cy + px * 0.72,
					w: Math.min(w, (Array.from(text).length * BOLD + 0.4) * px),
					h: hair
				});
			const boxed =
				painted || row.shape === 'solid' || row.shape === 'ink' || row.shape === 'outline';
			const inset = boxed ? padX * 0.6 : 0;
			const align = row.shape === 'leader' ? 'left' : 'center';
			line(text, px, cy, inset, w - inset * 2, color, true, align);
			if (row.detail)
				line(
					wrap(row.detail, Math.floor((w - padX * 2) / (13 * s * BODY)), 1)[0],
					13 * s,
					cy + 21 * s,
					inset,
					w - inset * 2,
					color,
					false,
					align,
					0.8
				);
			return {
				w,
				h,
				// A drawn button is its own shape. Only a chosen card colour has a card behind it.
				surface: painted ? surface : { surface: 'transparent' },
				radius: painted ? undefined : boxed ? round : 0,
				parts
			};
		}
		case 'social': {
			// The page darkens a light-on-brand caption until it passes for text.
			const shade =
				!row.circle &&
				!!row.title &&
				foreground(row.hex) === 'white' &&
				foreground(row.hex, true) === 'black';
			const hex = shade
				? [0, 2, 4]
						.map((i) =>
							Math.round(parseInt(row.hex.slice(i, i + 2), 16) * 0.76)
								.toString(16)
								.padStart(2, '0')
						)
						.join('')
				: row.hex;
			const brandInk = shade || foreground(row.hex) === 'white' ? '#ffffff' : '#000000';
			if (row.circle) {
				const d = (compact ? 44 : 56) * s;
				rect(`#${row.hex}`, { x: 0, y: 0, w: d, h: d });
				parts.push({
					kind: 'icon',
					platform: row.platform,
					color: brandInk,
					x: d * 0.275,
					y: d * 0.275,
					w: d * 0.45,
					h: d * 0.45
				});
				return { w: d, h: d, radius: d / 2, surface: { surface: 'transparent' }, parts };
			}
			const h = (compact ? 64 : 80) * s;
			const w = compact ? Math.min(width, h * 2.4) : width;
			const mark = h * 0.48;
			const backdrop = !painted;
			if (backdrop) rect(`#${hex}`, { x: 0, y: 0, w, h });
			else rect(fill, { x: 0, y: 0, w, h });
			const color = backdrop
				? brandInk
				: ink === '#ffffff' || ink === 'white' || theme.dark
					? '#ffffff'
					: '#000000';
			const title =
				row.title && !compact
					? wrap(row.title, Math.floor((w - mark - padX * 3) / (18 * s * BOLD)), 1)[0]
					: '';
			const x = title ? padX : (w - mark) / 2;
			parts.push({
				kind: 'icon',
				platform: row.platform,
				color,
				x,
				y: (h - mark) / 2,
				w: mark,
				h: mark
			});
			if (title)
				line(
					title,
					18 * s,
					h / 2,
					x + mark + 14 * s,
					w - x - mark - 14 * s - padX,
					backdrop ? brandInk : ink
				);
			return {
				w,
				h,
				surface: painted ? surface : { surface: 'transparent' },
				radius: undefined,
				parts
			};
		}
		case 'icons': {
			const d = 40 * s,
				gap = 10 * s;
			const count = Math.max(1, Math.min(row.marks.length, Math.floor((width + gap) / (d + gap))));
			const total = count * d + (count - 1) * gap;
			const left =
				row.align === 'center' ? (width - total) / 2 : row.align === 'right' ? width - total : 0;
			row.marks.slice(0, count).forEach(({ platform, hex }, i) => {
				const x = left + i * (d + gap);
				rect(`#${hex}`, { x, y: 0, w: d, h: d }, d / 2);
				parts.push({
					kind: 'icon',
					platform,
					color: foreground(hex) === 'white' ? '#ffffff' : '#000000',
					x: x + d * 0.27,
					y: d * 0.27,
					w: d * 0.46,
					h: d * 0.46
				});
			});
			return {
				w: compact ? total : width,
				h: d,
				radius: 0,
				surface: { surface: 'transparent' },
				parts
			};
		}
		case 'heading': {
			const px = Math.min(row.size, 34) * s;
			const inset = painted ? padX : 0;
			const rows = wrap(row.text, Math.floor((width - 2 * inset) / (px * BOLD)), 3);
			const h = rows.length * px * 1.2 + (painted ? padY * 2 : 0);
			if (painted) rect(fill, { x: 0, y: 0, w: width, h });
			rows.forEach((text, i) =>
				line(
					text,
					px,
					(painted ? padY : 0) + (i + 0.5) * px * 1.2,
					inset,
					width - 2 * inset,
					ink,
					true,
					row.align
				)
			);
			return { w: width, h, surface, radius: painted ? undefined : 0, parts };
		}
		case 'text': {
			const inset = painted ? padX : 0;
			const top = painted ? padY : 0;
			const { y: bottom, cut } = paragraphs(
				row.blocks,
				row.size * s,
				row.align,
				inset,
				width - 2 * inset,
				top,
				room - top,
				ink,
				line
			);
			const h = Math.max(painted ? 64 * s : 0, bottom + top);
			if (painted)
				parts.unshift({ kind: 'rect', fill, x: 0, y: 0, w: width, h, radius: 0, opacity: 1 });
			return { w: width, h, surface, radius: painted ? undefined : 0, parts, cut };
		}
		case 'card': {
			const { card } = row;
			const own = card.kind === 'photo' && card.image ? natural(card.image.cid) : undefined;
			const ratio = Math.max(0.6, Math.min(6, row.ratio || own || 1.5));
			const w = compact ? Math.min(width, 160 * s * Math.min(ratio, 2)) : width;
			const h = Math.min(w / ratio, room * 0.62);
			return { w, h, surface: card, card, parts: [] };
		}
	}
}

/** Placeholder entries in the List's own arrangement: where its live rows go. */
function entries(
	section: MiniRows,
	width: number,
	height: number,
	s: number,
	theme: RowTheme
): Made[] {
	const { view } = section;
	const made: Made[] = [];
	const bar = (parts: Part[], x: number, y: number, w: number, h: number, opacity = 0.16) =>
		parts.push({ kind: 'rect', fill: theme.ink, x, y, w, h, radius: h / 2, opacity });
	const block = (parts: Part[], x: number, y: number, w: number, h: number) =>
		parts.push({ kind: 'rect', fill: theme.ink, x, y, w, h, radius: 10 * s, opacity: 0.1 });
	const open: Surface = { surface: 'transparent' };
	if (view === 'grid' || view === 'gallery' || view === 'carousel') {
		const columns = view === 'carousel' ? 1 : section.phone ? 2 : 3;
		const gap = 12 * s;
		const w = view === 'carousel' ? width * 0.78 : (width - gap * (columns - 1)) / columns;
		// Grid and carousel entries are words on a faint tile. Only a gallery has pictures.
		const h = view === 'gallery' ? w : 132 * s;
		const count =
			view === 'carousel'
				? 2
				: columns * Math.max(1, Math.min(3, Math.floor((height + gap) / (h + gap))));
		for (let i = 0; i < count; i++) {
			const parts: Part[] = [];
			if (view === 'gallery') block(parts, 0, 0, w, h);
			else {
				parts.push({ kind: 'rect', fill: theme.ink, x: 0, y: 0, w, h, radius: 0, opacity: 0.06 });
				const inner = w - 24 * s;
				bar(parts, 12 * s, 14 * s, inner * 0.4, 8 * s);
				bar(parts, 12 * s, 34 * s, inner * 0.9, 12 * s, 0.34);
				bar(parts, 12 * s, 54 * s, inner * [0.6, 0.45, 0.75][i % 3], 12 * s, 0.34);
				bar(parts, 12 * s, 82 * s, inner * 0.92, 8 * s);
				bar(parts, 12 * s, 98 * s, inner * 0.7, 8 * s);
			}
			made.push({ w, h, radius: 16 * s, surface: open, parts });
		}
		return made;
	}
	const card = view === 'card';
	const brief = view === 'compact' || view === 'headlines';
	const pad = card ? 20 * s : 0;
	const h = (brief ? 44 : view === 'list' ? 80 : 92) * s + (card ? 32 * s : 0);
	const gap = (card ? 12 : brief ? 16 : view === 'list' ? 0 : 28) * s;
	if (view === 'featured') {
		// The lead entry in larger type. Its picture, if any, is on the live page only.
		const parts: Part[] = [];
		bar(parts, 0, 4 * s, width * 0.24, 9 * s);
		bar(parts, 0, 28 * s, width * 0.9, 20 * s, 0.34);
		bar(parts, 0, 60 * s, width * 0.62, 20 * s, 0.34);
		bar(parts, 0, 98 * s, width * 0.94, 9 * s);
		bar(parts, 0, 116 * s, width * 0.7, 9 * s);
		made.push({ w: width, h: 126 * s, radius: 0, surface: open, parts });
		made.push({ w: 0, h: 12 * s, radius: 0, surface: open, parts: [] });
		height -= 162 * s;
	}
	const count = Math.max(
		view === 'featured' ? 0 : 2,
		Math.min(5, Math.floor((height + gap) / (h + gap)))
	);
	const widths = [0.78, 0.6, 0.86, 0.52, 0.7];
	for (let i = 0; i < count; i++) {
		const parts: Part[] = [];
		const w = width - 2 * pad;
		const top = card ? 16 * s : view === 'list' ? 12 * s : 0;
		if (card)
			parts.push({
				kind: 'rect',
				fill: theme.ink,
				x: 0,
				y: 0,
				w: width,
				h,
				radius: 0,
				opacity: 0.06
			});
		if (view === 'list' && i)
			parts.push({
				kind: 'rect',
				fill: theme.ink,
				x: 0,
				y: 0,
				w: width,
				h: Math.max(1, s),
				radius: 0,
				opacity: 0.14
			});
		bar(parts, pad, top + 2 * s, w * 0.22, 9 * s);
		bar(parts, pad, top + 24 * s, w * widths[i % 5], 14 * s, 0.34);
		if (!brief) {
			bar(parts, pad, top + 54 * s, w * 0.94, 9 * s);
			if (view !== 'list') bar(parts, pad, top + 72 * s, w * widths[(i + 2) % 5], 9 * s);
		}
		made.push({
			w: width,
			h,
			// A card entry is a quiet tint, without the card border or shadow.
			...(card ? {} : { radius: 0 }),
			surface: open,
			parts
		});
		if (i < count - 1 && gap > 12 * s)
			made.push({ w: 0, h: gap - 12 * s, radius: 0, surface: open, parts: [] });
	}
	return made;
}

function arrange(
	section: MiniRows,
	width: number,
	height: number,
	s: number,
	radius: number,
	theme: RowTheme,
	natural: (cid: string) => number | undefined
) {
	const gap = 12 * s;
	const corner = (section.rounded === undefined ? radius : section.rounded ? 12 : 0) * s;
	const cells: Cell[] = [];
	const blank: MiniCard = { kind: 'fallback', text: '', surface: 'transparent' };
	const place = (item: Made, x: number, y: number) => {
		if (!item.w || !item.h || (!item.card && !item.parts.length)) return;
		cells.push({
			x,
			y,
			w: item.w,
			h: item.h,
			radius: Math.min(item.radius ?? corner, item.w / 2, item.h / 2),
			card: item.card ?? { ...blank, ...item.surface },
			...(!item.card && { parts: item.parts })
		});
	};
	let y = 0,
		shown = 0,
		cut = false;
	if (section.label) {
		const { parts, line, ink } = pen(theme, { surface: 'transparent' });
		const px = 18 * s;
		line(wrap(section.label, Math.floor(width / (px * BOLD)), 1)[0], px, px * 0.65, 0, width, ink);
		place({ w: width, h: px * 1.3, radius: 0, surface: { surface: 'transparent' }, parts }, 0, 0);
		y = px * 1.3 + gap;
	}
	if (section.kind === 'list') {
		const made = entries(section, width, height - y, s, theme);
		if (section.view === 'grid' || section.view === 'gallery' || section.view === 'carousel') {
			let x = 0;
			for (const item of made) {
				if (x + item.w > width + 0.01 && section.view !== 'carousel') {
					x = 0;
					y += item.h + gap;
				}
				if (y + item.h > height + 0.01) break;
				place(item, x, y);
				x += item.w + gap;
				shown++;
			}
			y += (made[0]?.h ?? 0) + gap;
		} else
			for (const item of made) {
				if (y + item.h > height + 0.01) break;
				place(item, 0, y);
				y += item.h + gap;
				if (item.w) shown++;
			}
		return { cells, height: Math.min(height, Math.max(0, y - gap)), shown, cut };
	}
	if (section.horizontal) {
		// One line of intrinsic shapes. Without wrap the page lets it run on.
		let line: Made[] = [];
		const flush = () => {
			if (!line.length) return true;
			const tall = Math.max(...line.map((item) => item.h));
			if (y + tall > height + 0.01) return false;
			const total = line.reduce((sum, item) => sum + item.w, 0) + gap * (line.length - 1);
			let x =
				section.align === 'center'
					? (width - total) / 2
					: section.align === 'end'
						? width - total
						: 0;
			for (const item of line) {
				place(item, Math.max(0, x), y + (tall - item.h) / 2);
				x += item.w + gap;
			}
			shown += line.length;
			y += tall + gap;
			line = [];
			return true;
		};
		for (const row of section.rows) {
			const item = make(row, width, height - y, s, theme, true, natural);
			const used = line.reduce((sum, other) => sum + other.w + gap, 0);
			if (line.length && used + item.w > width + 0.01) {
				if (!section.wrap || !flush()) break;
			}
			line.push(item);
		}
		flush();
	} else
		for (const row of section.rows) {
			const item = make(row, width, height - y, s, theme, false, natural);
			if (item.h <= 0 || y + item.h > height + 0.01) break;
			cut ||= !!item.cut;
			const x =
				item.w < width && row.kind === 'social' && section.align
					? section.align === 'center'
						? (width - item.w) / 2
						: width - item.w
					: 0;
			place(item, x, y);
			y += item.h + gap;
			shown++;
		}
	return {
		cells,
		height: Math.min(height, Math.max(0, y - gap)),
		shown,
		cut
	};
}

/** The largest print at which the opening rows still fit. Rows are never
 * squeezed or reordered: what does not fit whole is left to the page. */
export function fitRows(
	section: MiniRows,
	width: number,
	height: number,
	radius: number,
	theme: RowTheme,
	natural: (cid: string) => number | undefined = () => undefined,
	/** Page px across the column at the densest print: 350 holds up in a feed. */
	densest = 350
) {
	const { next: _next, ...own } = section;
	void _next;
	// Prose stays readable in a feed: a long text ends in an ellipsis instead.
	const loose = width / 250,
		dense = width / (own.kind === 'text' ? Math.min(densest, 300) : densest);
	let best = arrange(own, width, height, dense, radius, theme, natural);
	// Never trade a row the densest print can show for larger type.
	const goal = Math.min(best.shown, own.kind === 'links' ? 5 : 1);
	if (own.kind === 'list')
		best = arrange(own, width, height, (loose + dense) / 2, radius, theme, natural);
	else
		for (let i = 0; i < 5; i++) {
			const s = loose - ((loose - dense) * i) / 5;
			const tried = arrange(own, width, height, s, radius, theme, natural);
			if (tried.shown >= goal && !tried.cut) {
				best = tried;
				break;
			}
		}
	return { width, height: best.height, cells: best.cells };
}

/** Cards draw themselves, like a Grid cell. Rows carry their own marks. */
export const cellParts = (
	cell: { card: MiniCard; w: number; h: number; parts?: Part[] },
	theme: Parameters<typeof miniParts>[3],
	rail = false
) => cell.parts ?? miniParts(cell.card, cell.w, cell.h, theme, rail);
