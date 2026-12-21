import { availableRows, fitRows, type MiniRows } from '#lib/page/miniature-rows.ts';
import { drawCells } from './story-grid.ts';
import type { StoryStyle } from './story-style.ts';

/** The opening Links, List or Text section in phone order, between the profile
 * and the address. The same rows and marks as the link preview. */
export async function storyRows(
	ctx: CanvasRenderingContext2D,
	rows: MiniRows,
	style: StoryStyle,
	images: Map<string, ImageBitmap>,
	top: number,
	signal: AbortSignal
) {
	const layout = fitRows(
		availableRows(rows, (cid) => images.has(cid)),
		968,
		1640 - top,
		style.gridRadius,
		style,
		(cid) => {
			const image = images.get(cid);
			return image && image.width / image.height;
		},
		// A Story fills a phone screen, so it can hold the page's own density.
		440
	);
	await drawCells(ctx, layout, style, images, top + (1640 - top - layout.height) / 2, signal);
}
