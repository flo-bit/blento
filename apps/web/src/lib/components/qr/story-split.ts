/** The opening Split sections of a Story: the phone's own stacked order at the
 * full column, between the profile and the address. */
import {
	copyColors,
	fitSplit,
	panelFill,
	splitTones,
	type MiniSplit
} from '#lib/page/miniature-split.ts';
import { drawCells } from './story-grid.ts';
import type { StoryStyle } from './story-style.ts';

type Context = CanvasRenderingContext2D;
const column = 968;
const margin = (1080 - column) / 2;
const bottom = 1640;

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

export async function storySplit(
	ctx: Context,
	split: MiniSplit,
	style: StoryStyle,
	images: Map<string, ImageBitmap>,
	top: number,
	signal: AbortSignal
) {
	const title = (size: number) => `700 ${size}px ${style.titleFont}`;
	const body = (size: number, weight = 400) => `${weight} ${size}px ${style.bodyFont}`;
	const layout = fitSplit({ ...split, phone: true }, column, bottom - top, {
		clip: true,
		cardRadius: style.gridRadius,
		natural(cid) {
			const image = images.get(cid);
			return image && image.width / image.height;
		},
		count(text, size, width, max, bold) {
			ctx.font = bold ? title(size) : body(size);
			return wrap(ctx, text, width, max).length;
		}
	});
	const y = top + (bottom - top - layout.height) / 2;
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
	await drawCells(
		ctx,
		{
			width: layout.width,
			height: layout.height,
			cells: layout.boxes.flatMap((box) =>
				box.kind === 'media'
					? [{ x: box.x, y: box.y, w: box.w, h: box.h, radius: box.radius, card: box.card }]
					: []
			)
		},
		style,
		images,
		y,
		signal
	);
	ctx.textBaseline = 'middle';
	for (const box of layout.boxes) {
		if (box.kind !== 'copy') continue;
		const { copy } = box;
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
		const pill = copy.buttons.length ? box.button * 2.94 + 6.4 : 0;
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
			const widths = copy.buttons.map((label) => ctx.measureText(label).width + box.button * 2.8);
			const gap = box.button * 0.65;
			const total = widths.reduce((sum, w) => sum + w, 0) + gap * (widths.length - 1);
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
			copy.buttons.forEach((label, i) => {
				if (x + widths[i] > left + box.x + box.w + 1 && i) return;
				ctx.beginPath();
				ctx.roundRect(x, line + 6.4, widths[i], h, h / 2);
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
				ctx.fillText(label, x + widths[i] / 2, line + 6.4 + h / 2, widths[i] - box.button);
				ctx.fillStyle = ink;
				x += widths[i] + gap;
			});
		}
	}
	ctx.restore();
	ctx.textAlign = 'center';
}
