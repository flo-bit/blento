/** The opening Split sections of a Story: the phone's own stacked order at the
 * full column, between the profile and the address. */
import {
	copyColors,
	fitSplit,
	panelFill,
	splitTones,
	type MiniSplit
} from '#lib/page/miniature-split.ts';
import { column, margin, storyFrame, storyGrid } from './story-grid.ts';
import type { StoryStyle } from './story-style.ts';

type Context = CanvasRenderingContext2D;
const fonts = (style: StoryStyle) => ({
	title: (size: number) => `700 ${size}px ${style.titleFont}`,
	body: (size: number, weight = 400) => `${weight} ${size}px ${style.bodyFont}`
});

// Words first, then graphemes for a long unbroken name. Never measure more than is drawn.
function wrap(ctx: Context, text: string, width: number, max: number) {
	const rows: string[] = [];
	let row = '';
	const fits = (value: string) => ctx.measureText(value).width <= width;
	for (const word of text.slice(0, 600).split(' ')) {
		const next = row ? `${row} ${word}` : word;
		if (fits(next)) row = next;
		else {
			if (row) rows.push(row);
			row = word;
			while (!fits(row) && row.length > 1) {
				let end = row.length - 1;
				while (end > 1 && !fits(row.slice(0, end))) end--;
				rows.push(row.slice(0, end));
				row = row.slice(end);
			}
		}
		if (rows.length > max) break;
	}
	if (row) rows.push(row);
	if (rows.length > max) {
		rows.length = max;
		let last = rows[max - 1];
		while (last.length > 1 && !fits(`${last}…`)) last = last.slice(0, -1);
		rows[max - 1] = `${last.trimEnd()}…`;
	}
	return rows;
}

export function storySplitLayout(
	ctx: Context,
	split: MiniSplit,
	profile: number,
	address: number,
	style: StoryStyle,
	natural: (cid: string) => number | undefined
) {
	const { title, body } = fonts(style);
	return storyFrame(profile, address, (available) =>
		fitSplit({ ...split, phone: true }, column, available, {
			clip: true,
			cardRadius: style.gridRadius,
			natural,
			measure(label, size) {
				ctx.font = body(size, 600);
				return ctx.measureText(label).width;
			},
			count(text, size, width, max, bold) {
				ctx.font = bold ? title(size) : body(size);
				return wrap(ctx, text, width, max).length;
			}
		})
	);
}

export async function storySplit(
	ctx: Context,
	layout: ReturnType<typeof storySplitLayout>,
	style: StoryStyle,
	images: Map<string, ImageBitmap>,
	signal: AbortSignal
) {
	const { title, body } = fonts(style);
	const { y } = layout;
	// A tall opening panel is scaled to stay whole, then centred like the page column.
	const left = margin + (column - layout.width) / 2;
	// The canvas normalises any CSS colour of the theme to #rrggbb.
	const hex = (value: string) => {
		ctx.fillStyle = '#000000';
		ctx.fillStyle = value;
		return String(ctx.fillStyle);
	};
	const tones = splitTones(hex(style.accent), style.ink, style.onAccent, style.panel);
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, y, 1080, layout.height);
	ctx.clip();
	for (const box of layout.boxes) {
		if (box.kind !== 'panel') continue;
		ctx.globalAlpha = box.opacity;
		ctx.fillStyle = panelFill(box.fill, tones);
		ctx.beginPath();
		ctx.roundRect(left + box.x, y + box.y, box.w, box.h, box.radius);
		ctx.fill();
		ctx.globalAlpha = 1;
	}
	const cells = layout.boxes.flatMap((box) =>
		box.kind === 'media' ? [{ ...box, x: left + box.x, y: y + box.y, phoneHeight: box.h }] : []
	);
	await storyGrid(ctx, { scale: layout.scale, cells }, style, images, signal);
	ctx.textBaseline = 'middle';
	for (const box of layout.boxes) {
		if (box.kind !== 'copy') continue;
		const { copy, pills } = box;
		const { text: ink, button: fill, onButton } = copyColors(box.ink, tones);
		const edge =
			left + box.x + (copy.align === 'center' ? box.w / 2 : copy.align === 'right' ? box.w : 0);
		ctx.textAlign = copy.align;
		ctx.fillStyle = ink;
		ctx.font = title(box.title.size);
		const head = copy.title
			? wrap(ctx, copy.title, box.title.width, Math.max(1, box.title.lines))
			: [];
		ctx.font = body(box.text.size);
		const text = copy.text ? wrap(ctx, copy.text, box.text.width, box.text.lines) : [];
		const pill = pills.length ? box.button * 3.34 : 0;
		const blocks = [
			head.length * box.title.size * 1.09,
			text.length * box.text.size * 1.5,
			pill
		].filter(Boolean);
		const height = blocks.reduce((sum, h) => sum + h, 0) + box.gap * (blocks.length - 1);
		let line =
			y +
			box.band.y +
			(copy.place === 'start' ? 0 : copy.place === 'end' ? 1 : 0.5) * (box.band.h - height);
		ctx.font = title(box.title.size);
		ctx.letterSpacing = `${-box.title.size * 0.043}px`;
		for (const row of head) {
			ctx.fillText(row, edge, line + box.title.size * 0.545);
			line += box.title.size * 1.09;
		}
		ctx.letterSpacing = '0px';
		if (head.length) line += box.gap;
		ctx.font = body(box.text.size);
		ctx.globalAlpha = 0.88;
		for (const row of text) {
			ctx.fillText(row, edge, line + box.text.size * 0.75);
			line += box.text.size * 1.5;
		}
		ctx.globalAlpha = 1;
		if (text.length) line += box.gap;
		if (pill) {
			ctx.font = body(box.button, 600);
			const gap = box.button * 0.65;
			const total = pills.reduce((sum, { w }) => sum + w, 0) + gap * (pills.length - 1);
			let x =
				left +
				box.x +
				(copy.align === 'center'
					? (box.w - total) / 2
					: copy.align === 'right'
						? box.w - total
						: 0);
			const h = box.button * 2.94;
			ctx.textAlign = 'center';
			line += box.button * 0.4;
			pills.forEach(({ label, w }, i) => {
				ctx.beginPath();
				ctx.roundRect(x, line, w, h, h / 2);
				if (i) {
					ctx.lineWidth = Math.max(2, box.button / 10);
					ctx.strokeStyle = ink;
					ctx.stroke();
					ctx.fillStyle = ink;
				} else {
					ctx.fillStyle = fill;
					ctx.fill();
					ctx.fillStyle = onButton;
				}
				const [text] = wrap(ctx, label, w - box.button * 1.6, 1);
				ctx.fillText(text, x + w / 2, line + h / 2, w - box.button * 1.6);
				ctx.fillStyle = ink;
				x += w + gap;
			});
		}
	}
	ctx.restore();
	ctx.textAlign = 'center';
}
