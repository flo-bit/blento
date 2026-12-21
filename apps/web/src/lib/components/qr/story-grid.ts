import { fitGrid, type MiniGrid } from '#lib/page/miniature.ts';
import { fitMedia, type MiniMedia } from '#lib/page/miniature-media.ts';
import type { Part } from '#lib/page/cards/miniature-parts.ts';
import { cellParts } from '#lib/page/miniature-rows.ts';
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
	art: Map<ArtPart, HTMLImageElement>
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
				(part.kind === 'art' && (part.art === 'drawing' || part.art === 'analog'));
			const frame = part.kind === 'image' ? part.frame : undefined;
			const scale =
				(contain ? Math.min : Math.max)(w / media.width, h / media.height) *
				((frame?.zoom ?? 100) / 100);
			const width = media.width * scale,
				height = media.height * scale;
			// Album sleeves are inset. Full-bleed photos already have the cell clip.
			const inset = part.kind === 'image' && (x !== 0 || y !== 0);
			if (inset) {
				ctx.save();
				ctx.beginPath();
				ctx.rect(x, y, w, h);
				ctx.clip();
			}
			ctx.drawImage(
				media,
				x + ((w - width) * (frame?.x ?? 500)) / 1000,
				y + ((h - height) * (frame?.y ?? 500)) / 1000,
				width,
				height
			);
			if (inset) ctx.restore();
			return;
		}
		case 'line':
			ctx.font = part.bold
				? `${style.heading} ${part.size}px ${style.titleFont}`
				: `500 ${part.size}px ${style.bodyFont}`;
			ctx.fillStyle = part.color;
			ctx.globalAlpha = part.opacity;
			ctx.textAlign = part.align;
			ctx.fillText(
				part.text,
				x + (part.align === 'center' ? w / 2 : part.align === 'right' ? w : 0),
				y + h / 2,
				w
			);
			ctx.globalAlpha = 1;
	}
}

export async function storyGrid(
	ctx: Context,
	grid: MiniGrid,
	style: StoryStyle,
	images: Map<string, ImageBitmap>,
	top: number,
	signal: AbortSignal
) {
	const layout = fitGrid(grid, 960, 1310 - top, style.gridMargin, style.gridRadius);
	return drawCells(ctx, layout, style, images, top + (1310 - top - layout.height) / 2, signal);
}

export async function storyMedia(
	ctx: Context,
	flow: MiniMedia,
	style: StoryStyle,
	images: Map<string, ImageBitmap>,
	top: number,
	signal: AbortSignal
) {
	const layout = fitMedia(flow, 968, 1640 - top, style.gridRadius, (cid) => {
		const image = images.get(cid);
		return image && image.width / image.height;
	});
	const y = top + (1640 - top - layout.height) / 2;
	ctx.save();
	ctx.beginPath();
	ctx.rect(56, y, 968, layout.height);
	ctx.clip();
	await drawCells(ctx, layout, style, images, y, signal, flow.kind === 'carousel');
	ctx.restore();
}

export async function drawCells(
	ctx: Context,
	layout: Omit<ReturnType<typeof fitGrid>, 'cells'> & {
		cells: (ReturnType<typeof fitGrid>['cells'][number] & { parts?: Part[] })[];
	},
	style: StoryStyle,
	images: Map<string, ImageBitmap>,
	top: number,
	signal: AbortSignal,
	rail = false
) {
	const art = new Map<ArtPart, HTMLImageElement>();
	const cells = layout.cells.map(({ card, w, h, ...rest }) => {
		if ('image' in card && card.image && !images.has(card.image.cid))
			card = { ...card, image: undefined };
		return { ...rest, w, h, card, parts: cellParts({ ...rest, card, w, h }, style, rail) };
	});
	await Promise.allSettled(
		cells.flatMap(({ parts }) =>
			parts.map(async (part) => {
				if (part.kind === 'art' || part.kind === 'icon') art.set(part, await symbol(part));
			})
		)
	);
	signal.throwIfAborted();
	for (const { x, y, w, h, radius, card, parts } of cells) {
		ctx.save();
		ctx.translate(540 - layout.width / 2 + x, top + y);
		ctx.beginPath();
		ctx.roundRect(0, 0, w, h, radius);
		if (style.shadow && card.surface !== 'transparent') {
			ctx.shadowColor = style.shadow === 'block' ? style.ink : '#0003';
			ctx.shadowBlur = style.shadow === 'block' ? 0 : 16;
			ctx.shadowOffsetY = 6;
			ctx.shadowOffsetX = style.shadow === 'block' ? 5 : 0;
			ctx.fillStyle = style.panel;
			ctx.fill();
			ctx.shadowColor = 'transparent';
		}
		ctx.clip();
		for (const part of parts) paint(ctx, part, style, images, art);
		if (style.border && card.surface !== 'transparent') {
			ctx.beginPath();
			ctx.roundRect(0, 0, w, h, radius);
			ctx.lineWidth = style.border * 2;
			ctx.strokeStyle = style.ink;
			ctx.stroke();
		}
		ctx.restore();
	}
}
