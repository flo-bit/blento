/**
 * Draws a share card with Takumi (the renderer Kit's `og-render` uses, same pinned version).
 * Fonts and images come in as bytes; this module reads nothing itself.
 */
import { initSync, Renderer } from '@takumi-rs/wasm';
import type { FontId } from '@atmo-dev/kit/page-theme';
import { fits, pickLayout, type ImageRef, type ShareCard, type ShareContent } from './card.ts';
import { cardGraphics, cardImages, HEIGHT, imageKey, layoutNode, WIDTH } from './layouts.ts';
import { iconArt, miniatureArt, type Art } from '#lib/page/cards/miniature-art.ts';
import { availableMedia } from '#lib/page/miniature-media.ts';
import { availableRows, rowCards } from '#lib/page/miniature-rows.ts';
import { availableSplit, splitImages } from '#lib/page/miniature-split.ts';

export interface RenderAssets {
	wasm: WebAssembly.Module | BufferSource;
	/** A font of the site's set, and `noto-sans` for scripts the set does not cover. */
	font: (id: FontId | 'noto-sans', weight?: 400 | 700) => Promise<ArrayBuffer | Uint8Array>;
	/** A trusted JPEG of the owner's blob, or undefined to leave its space empty. */
	image: (ref: ImageRef) => Promise<Uint8Array | undefined>;
	/** A platform's icon as SVG, drawn from code. */
	icon: (platform: string) => string | undefined;
}

let initialized: unknown;
function init(wasm: RenderAssets['wasm']) {
	if (initialized === wasm) return;
	initSync({ module: wasm });
	initialized = wasm;
}

/** Just the aspect, from already supplied bytes. The CDN serves baseline or
 * progressive JPEG, first review can also supply the bundled WebP originals. */
export function aspect(bytes: Uint8Array) {
	const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	if (bytes[0] === 255 && bytes[1] === 216) {
		for (let i = 2; i + 9 < bytes.length && bytes[i] === 255;) {
			const marker = bytes[i + 1];
			if (marker === 0xc0 || marker === 0xc2) return data.getUint16(i + 7) / data.getUint16(i + 5);
			if (marker === 0xda) break;
			i += 2 + data.getUint16(i + 2);
		}
	} else if (bytes.length >= 30 && data.getUint32(8) === 0x57454250) {
		switch (bytes[15]) {
			case 32:
				return (data.getUint16(26, true) & 16383) / (data.getUint16(28, true) & 16383);
			case 76:
				return (
					((data.getUint16(21, true) & 16383) + 1) /
					(((data.getUint32(21, true) >>> 14) & 16383) + 1)
				);
			case 88:
				return (data.getUint16(24, true) + 1) / (data.getUint16(27, true) + 1);
		}
	}
}

const VARIABLE: FontId[] = ['geist', 'geist-mono', 'nunito', 'source-serif-4'];

export async function renderShareCard(
	card: ShareCard,
	assets: RenderAssets,
	format: 'jpeg' | 'png' = 'jpeg'
): Promise<Uint8Array> {
	return (await drawShareCard(card, assets, format)).bytes;
}

/** `complete`: every picture was drawn. A card missing some is not worth keeping. */
export async function drawShareCard(
	card: ShareCard,
	assets: RenderAssets,
	format: 'jpeg' | 'png' = 'jpeg'
): Promise<{ bytes: Uint8Array; complete: boolean }> {
	init(assets.wasm);
	// Loaded in rounds: without a picture that failed, another may move into view (Bento draws
	// only its first tiles). At most three rounds; each picture is asked for once.
	const loaded: { src: string; data?: Uint8Array }[] = [];
	const failed = new Set<string>();
	for (let round = 0; round < 3; round++) {
		const drawn = failed.size ? withoutImages(card, failed) : card;
		const wanted = cardImages(drawn).filter((ref) => !loaded.some((i) => i.src === imageKey(ref)));
		if (!wanted.length) break;
		for (const item of await Promise.all(
			wanted.map(async (ref) => ({ src: imageKey(ref), data: await assets.image(ref) }))
		)) {
			loaded.push(item);
			if (!item.data) failed.add(item.src);
		}
	}
	const usable = loaded.filter((i): i is { src: string; data: Uint8Array } => !!i.data);

	const renderer = new Renderer();
	try {
		const families = new Set<FontId>([card.theme.heading, card.theme.body]);
		for (const id of families) {
			if (!VARIABLE.includes(id)) continue;
			await renderer.registerFont({ name: id, data: await assets.font(id) });
		}
		for (const weight of [400, 700] as const)
			await renderer.registerFont({
				name: 'noto-sans',
				weight,
				data: await assets.font('noto-sans', weight)
			});
		const draw = (drawn: ShareCard, images: typeof usable) => {
			const root = layoutNode(drawn, (cid) => {
				const file = images.find((image) => image.src === imageKey({ cid }));
				return file && aspect(file.data);
			});
			const icons = cardGraphics(root).flatMap((src) => {
				const [kind, name, value, light] = src.split(':');
				const svg =
					kind === 'mini'
						? miniatureArt(name as Art, value, light === '1')
						: iconArt(assets.icon(name), `#${value}`);
				return svg ? [{ src, data: new TextEncoder().encode(svg) }] : [];
			});
			return renderer.render(root as never, {
				width: WIDTH,
				height: HEIGHT,
				format,
				...(format === 'jpeg' && { quality: 86 }),
				images: [...images, ...icons].map((i) => ({ ...i, cache: 'none' as const }))
			});
		};
		// Pictures that did not load are left out, and the layout chosen again without them.
		const first = failed.size ? withoutImages(card, failed) : card;
		try {
			return { bytes: await draw(first, usable), complete: !failed.size };
		} catch (cause) {
			// A picture that does not decode: once more without pictures, not a broken preview.
			if (!usable.length) throw cause;
			const bytes = await draw(withoutImages(card, new Set(contentImages(card.content))), []);
			return { bytes, complete: false };
		}
	} finally {
		renderer.free();
	}
}

/** The card without pictures that did not load: their tiles go, and the layout is chosen again. */
export function withoutImages(card: ShareCard, failed: Set<string>): ShareCard {
	const ok = (ref?: ImageRef) => (ref && !failed.has(imageKey(ref)) ? ref : undefined);
	const c = card.content;
	const content: ShareContent = {
		...c,
		avatar: ok(c.avatar),
		media: c.media && availableMedia(c.media, (cid) => !!ok({ cid })),
		rows: c.rows && availableRows(c.rows, (cid) => !!ok({ cid })),
		split: c.split && availableSplit(c.split, (cid) => !!ok({ cid })),
		grid: c.grid && {
			...c.grid,
			cells: c.grid.cells.map((cell) => {
				const card = cell.card;
				return 'image' in card ? { ...cell, card: { ...card, image: ok(card.image) } } : cell;
			})
		},
		banner: ok(c.banner),
		hero: ok(c.hero),
		photos: c.photos.filter((p) => ok(p)),
		tiles: c.tiles.flatMap((t) =>
			t.kind === 'photo' && !ok(t.image)
				? []
				: t.kind === 'link' && t.image && !ok(t.image)
					? [{ ...t, image: undefined }]
					: [t]
		),
		...(c.article && { article: { ...c.article, cover: ok(c.article.cover) } })
	};
	// Never fill a failed opening window with a second batch from deeper
	// sections, a hidden profile banner, or an unrelated hero.
	if (
		(card.layout === 'gallery' && c.media && !content.media) ||
		(card.layout === 'links' && c.rows && !content.rows) ||
		(card.layout === 'split' && !content.split)
	) {
		return { ...card, layout: 'profile', content: { ...content, banner: undefined, photos: [] } };
	}
	const layout = fits(card.layout, content) ? card.layout : pickLayout('auto', content);
	return { ...card, layout, content };
}

/** Every picture the content names, drawn or not. */
function contentImages(c: ShareContent): string[] {
	return [
		c.avatar,
		c.banner,
		c.hero,
		c.article?.cover,
		...(c.grid?.cells.map(({ card }) => ('image' in card ? card.image : undefined)) ?? []),
		...(c.media?.cards.map((card) => ('image' in card ? card.image : undefined)) ?? []),
		...(c.rows ? rowCards(c.rows).map((card) => ('image' in card ? card.image : undefined)) : []),
		...(c.split ? splitImages(c.split).map((cid) => ({ cid })) : []),
		...c.photos,
		...c.tiles.map((t) => (t.kind === 'photo' || t.kind === 'link' ? t.image : undefined))
	].flatMap((ref) => (ref ? [imageKey(ref)] : []));
}
