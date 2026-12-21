import type { MiniGrid } from '#lib/page/miniature.ts';
import { fitMedia, type MiniMedia } from '#lib/page/miniature-media.ts';
import { miniParts, type Part } from '#lib/page/cards/miniature-parts.ts';
import {
	fitRows,
	isRows,
	type FittedCell,
	type MiniRows,
	type RowTheme
} from '#lib/page/miniature-rows.ts';
import { iconArt, miniatureArt } from '#lib/page/cards/miniature-art.ts';
import type { StoryStyle } from './story-style.ts';
import { platformSvg } from '#lib/page/platforms.ts';

type Context = CanvasRenderingContext2D;
type ArtPart = Extract<Part, { kind: 'art' | 'icon' }>;

// Only closed, code-generated art. No markup, colors or URLs from records.
async function symbol(part: ArtPart) {
	const image = new Image();
	const svg =
		part.kind === 'icon'
			? iconArt(platformSvg(part.platform), part.color)?.replace(
					/<svg\b/,
					'<svg width="256" height="256"'
				)
			: miniatureArt(part.art, part.cid, part.light);
	if (!svg) throw new Error('Missing local icon');
	const src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
	try {
		image.src = src;
		await image.decode();
		return image;
	} finally {
		URL.revokeObjectURL(src);
	}
}

function paint(
	ctx: Context,
	part: Part,
	style: StoryStyle,
	images: Map<string, ImageBitmap>,
	art: Map<ArtPart, HTMLImageElement>,
	phoneHeight: number
) {
	const { x, y, w, h } = part;
	switch (part.kind) {
		case 'rect':
			ctx.globalAlpha = part.opacity;
			ctx.fillStyle = part.fill;
			ctx.beginPath();
			ctx.roundRect(x, y, w, h, part.radius);
			ctx.fill();
			ctx.globalAlpha = 1;
			return;
		case 'image':
		case 'icon':
		case 'art': {
			const media = part.kind === 'image' ? images.get(part.cid) : art.get(part);
			if (!media) return;
			const contain =
				(part.kind === 'image' && part.contain) ||
				part.kind === 'icon' ||
				(part.kind === 'art' && part.art !== 'map' && part.art !== 'wash');
			const frame = part.kind === 'image' ? part.frame : undefined;
			const fit = contain ? Math.min : Math.max;
			const scale = fit(w / media.width, h / media.height);
			const zoom = (frame?.zoom ?? 100) / 100;
			const width = media.width * scale * zoom,
				height = media.height * scale * zoom;
			// Center the new crop on the original phone crop, not on the
			// uncropped photo. One scale for both axes keeps the photo intact.
			const ratio = scale / fit(w / media.width, phoneHeight / media.height);
			const offset = (size: number, original: number, image: number, position = 500) => {
				const center = (size - image) / 2;
				if (!frame || contain) return center;
				return Math.min(
					0,
					Math.max(size - image, center + (original * ratio - image) * (position / 1000 - 0.5))
				);
			};
			// Album sleeves have a smaller crop than the outer card clip.
			const inset = part.kind === 'image' && (x !== 0 || y !== 0);
			if (inset) {
				ctx.save();
				ctx.beginPath();
				ctx.rect(x, y, w, h);
				ctx.clip();
			}
			ctx.drawImage(
				media,
				x + offset(w, w, width, frame?.x),
				y + offset(h, phoneHeight, height, frame?.y),
				width,
				height
			);
			if (inset) ctx.restore();
			return;
		}
		case 'line': {
			const font = (size: number) =>
				part.body
					? `${part.bold ? 700 : 500} ${size}px ${style.bodyFont}`
					: `${style.heading} ${size}px ${style.titleFont}`;
			ctx.font = font(part.size);
			const measured = ctx.measureText(part.text).width;
			if (measured > w) ctx.font = font((part.size * w) / measured);
			ctx.fillStyle = part.color;
			ctx.globalAlpha = part.opacity;
			ctx.textAlign = part.align;
			ctx.fillText(
				part.text,
				x + (part.align === 'center' ? w / 2 : part.align === 'right' ? w : 0),
				y + h / 2
			);
			ctx.globalAlpha = 1;
		}
	}
}

export const column = 936;
export const margin = (1080 - column) / 2;

/** Keep the phone's tracks, varying row pitch instead of scaling down the whole
 * column. Photos still cover their individual frames and artwork stays square. */
function phoneGrid(
	grid: MiniGrid,
	available: number,
	style: Pick<StoryStyle, 'gridMargin' | 'gridRadius'>
) {
	const scale = column / 374;
	const gap = Math.min(36, 2 * style.gridMargin * scale);
	const pitch = (column + gap) / grid.columns;
	const row = Math.min((available + gap) / grid.rows, pitch * 1.25);
	return {
		scale,
		height: row * grid.rows - gap,
		cells: grid.cells.map(({ x, y, w, h, card }) => ({
			x: x * pitch,
			y: y * row,
			w: w * pitch - gap,
			h: h * row - gap,
			phoneHeight: h * pitch - gap,
			radius: Math.min(style.gridRadius * scale, (Math.min(w * pitch, h * row) - gap) / 2),
			card
		}))
	};
}

/** Center the opening between the measured profile and address. A Split that
 * already contains the masthead needs neither a profile nor its extra gap. */
export function storyFrame<T extends { height: number }>(
	profile: number,
	address: number,
	fit: (available: number) => T
) {
	const spacing = 48;
	const before = profile ? profile + spacing : 0;
	const available = 1920 - margin * 2 - before - address - spacing;
	const layout = fit(available);
	const top = margin + (available - layout.height) / 2;
	const y = top + before;
	return { ...layout, top, y, address: y + layout.height + spacing };
}

/** Media and rows already fit the frame and need no phone crop adjustment. */
export function storyLayout(
	opening: MiniGrid | MiniMedia | MiniRows,
	profile: number,
	address: number,
	style: Pick<StoryStyle, 'gridMargin' | 'gridRadius'> & RowTheme,
	natural: (cid: string) => number | undefined = () => undefined
) {
	const {
		top,
		address: baseline,
		y,
		scale,
		cells
	} = storyFrame(profile, address, (available) =>
		'cards' in opening
			? fitMedia(opening, column, available, style.gridRadius, natural)
			: isRows(opening)
				? fitRows(opening, column, available, style.gridRadius, style, natural, 440)
				: phoneGrid(opening, available, style)
	);
	return {
		top,
		scale,
		address: baseline,
		cells: cells.map((cell: FittedCell & { phoneHeight?: number }) => ({
			...cell,
			x: margin + cell.x,
			y: y + cell.y,
			phoneHeight: cell.phoneHeight ?? cell.h
		}))
	};
}

export async function storyGrid(
	ctx: Context,
	layout: Pick<ReturnType<typeof storyLayout>, 'scale' | 'cells'>,
	style: StoryStyle,
	images: Map<string, ImageBitmap>,
	signal: AbortSignal
) {
	const art = new Map<ArtPart, HTMLImageElement>();
	const cells = layout.cells.map(({ card, w, h, parts: marks, ...rest }) => {
		if ('image' in card && card.image && !images.has(card.image.cid))
			card = { ...card, image: undefined };
		// Row marks already use output pixels. Only card artwork uses the print scale.
		const print = marks ? 1 : 1.5;
		const parts =
			marks ??
			miniParts(
				card,
				w / print,
				h / print,
				style,
				layout.scale / print,
				rest.radius / print,
				style.border / print
			);
		return { ...rest, w, h, card, parts, print };
	});
	await Promise.allSettled(
		cells.flatMap(({ parts }) =>
			parts.map(async (part) => {
				if (part.kind === 'art' || part.kind === 'icon') art.set(part, await symbol(part));
			})
		)
	);
	signal.throwIfAborted();
	for (const { x, y, w, h, phoneHeight, radius, card, parts, print } of cells) {
		ctx.save();
		ctx.translate(x, y);
		ctx.beginPath();
		ctx.roundRect(0, 0, w, h, radius);
		if (style.shadow && card.surface !== 'transparent') {
			ctx.shadowColor = style.shadow === 'block' ? style.finish.stroke : '#0003';
			ctx.shadowBlur = style.shadow === 'block' ? 0 : 16;
			ctx.shadowOffsetY = 6;
			ctx.shadowOffsetX = style.shadow === 'block' ? style.finish.shadowX * 1.25 : 0;
			ctx.fillStyle = style.panel;
			ctx.fill();
			ctx.shadowColor = 'transparent';
		}
		ctx.clip();
		ctx.save();
		ctx.scale(print, print);
		for (const part of parts) paint(ctx, part, style, images, art, phoneHeight / print);
		ctx.restore();
		if (style.border && card.surface !== 'transparent') {
			ctx.beginPath();
			ctx.roundRect(0, 0, w, h, radius);
			ctx.lineWidth = style.border * 2;
			ctx.globalAlpha = style.finish.opacity;
			ctx.strokeStyle = style.finish.stroke;
			ctx.stroke();
		}
		ctx.restore();
	}
}
