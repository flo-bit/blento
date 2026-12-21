import { fits, isLayout, LAYOUTS, type RenderLayout } from './card.ts';
import type { ShareSource } from './read.ts';
import { renderShareCard, type RenderAssets } from './render.ts';
import { shareCard } from './share.ts';
import { isPhotoSlot } from './preview-photo.ts';
import type { ShareTheme } from './theme.ts';

function placeholder({ faint, muted }: ShareTheme) {
	return new TextEncoder()
		.encode(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
		<rect width="400" height="400" fill="${faint}"/>
		<g stroke="${muted}" stroke-width="5" fill="none" stroke-linejoin="round">
			<rect x="162" y="168" width="76" height="64" rx="8"/>
			<circle cx="184" cy="188" r="7"/><path d="M172 232l42-42 24 24"/>
		</g></svg>`);
}

/** First publish shows one card, exactly the choice the public image route makes.
 * Only Settings needs to wait for the other layouts (for its picker). */
export async function renderPreviews(source: ShareSource, assets: RenderAssets, single = false) {
	const card = single ? shareCard(source) : shareCard(source, 'auto');
	const layouts: RenderLayout[] = single
		? [card.layout]
		: LAYOUTS.filter((layout) => fits(layout, card.content));
	// Auto can have its own thumbnail without becoming a selectable layout.
	if (!single && !isLayout(card.layout)) layouts.unshift(card.layout);
	const images: { layout: RenderLayout; src: string; pendingPhotos?: boolean }[] = [];
	for (const layout of layouts) {
		let pendingPhotos = false;
		const bytes = await renderShareCard(
			{ ...card, layout },
			{
				...assets,
				async image(ref) {
					if (!isPhotoSlot(ref.cid)) return assets.image(ref);
					// Only note placeholders the selected layout actually draws. These
					// review-only slots never resolve to a repository or CDN request.
					pendingPhotos = true;
					return placeholder(card.theme);
				}
			}
		);
		let raw = '';
		for (let i = 0; i < bytes.length; i += 0x8000)
			raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
		images.push({
			layout,
			src: `data:image/jpeg;base64,${btoa(raw)}`,
			...(pendingPhotos ? { pendingPhotos: true } : {})
		});
	}
	return { auto: card.layout, images };
}
