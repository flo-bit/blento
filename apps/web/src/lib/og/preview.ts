import { fits, LAYOUTS, type Layout } from './card.ts';
import type { ShareSource } from './read.ts';
import { renderShareCard, type RenderAssets } from './render.ts';
import { shareCard } from './share.ts';

/** First publish shows one card, exactly the choice the public image route makes.
 * Only Settings needs to wait for the other layouts (for its picker). */
export async function renderPreviews(source: ShareSource, assets: RenderAssets, single = false) {
	const card = single ? shareCard(source) : shareCard(source, 'auto');
	const layouts = single ? [card.layout] : LAYOUTS.filter((layout) => fits(layout, card.content));
	const images: { layout: Layout; src: string }[] = [];
	for (const layout of layouts) {
		const bytes = await renderShareCard({ ...card, layout }, assets);
		let raw = '';
		for (let i = 0; i < bytes.length; i += 0x8000)
			raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
		images.push({ layout, src: `data:image/jpeg;base64,${btoa(raw)}` });
	}
	return { auto: card.layout, images };
}
