import { isDid } from '@atcute/lexicons/syntax';
import { CDN_URL } from '#lib/atproto/settings.ts';
import { safePath } from '#lib/atmo/store/links.ts';
import { blobRef, label, rasterCid } from '#lib/page/share-content.ts';
import { isPhotoSlot } from '#lib/og/preview-photo.ts';
import { openingDetails, showsIdentity, viewMiniature } from '#lib/page/miniature.ts';
import { availableMedia } from '#lib/page/miniature-media.ts';
import { column, margin, storyGrid, storyLayout } from './story-grid.ts';
import { storySplit, storySplitLayout } from './story-split.ts';
import {
	availableSplit,
	isMasthead,
	shownSplitLeaves,
	splitImages,
	viewSplitLeaves
} from '#lib/page/miniature-split.ts';
import { availableRows, LIVE, printedIdentity, rowCards } from '#lib/page/miniature-rows.ts';
import type { AtmoView, Leaf, ViewNode } from '#lib/page/types.ts';
import type { PublishedWebsite, StoryDetails } from './website.ts';
import { paper, storyStyle, type StoryStyle } from './story-style.ts';

const validOwner = (did: string) => isDid(did) && !did.includes('/');

// Only the two image routes produced by loadView, for this DID. Never fetch the
// shared address, a draft blob, a redirect or an arbitrary og:image.
export function publishedImage({ did, image }: PublishedWebsite, origin: string) {
	if (!validOwner(did)) return;
	const path = `/${did}/og.jpg`;
	if (!image) return origin + path;
	if (!URL.canParse(image)) return;
	const url = new URL(image);
	if (url.username || url.password || url.hash) return;
	if (url.origin === origin && url.pathname === path) {
		for (const [key, value] of url.searchParams) {
			if (key === 'p' && safePath(value) === value) continue;
			if (key === 'v' && /^[a-f0-9]{1,24}$/.test(value)) continue;
			return;
		}
		return url.href;
	}
	const prefix = `/img/feed_fullsize/plain/${did}/`;
	if (
		url.origin === new URL(CDN_URL).origin &&
		!url.search &&
		url.pathname.startsWith(prefix) &&
		/^b[a-z2-7]{20,100}@jpeg$/.test(url.pathname.slice(prefix.length))
	)
		return url.href;
}

// Every leaf a share may read. Unlike the page, never one under a hidden nested section.
function shown(nodes: ViewNode[], out: Leaf[] = []) {
	for (const node of nodes) {
		if (node.type === 'profile' || node.hidden) continue;
		if (node.type === 'leaf') out.push(node);
		else if (node.type === 'flow' && node.sectionKind === 'split')
			out.push(...shownSplitLeaves(viewSplitLeaves(node)));
		else shown(node.children, out);
	}
	return out;
}

// Only run for the owner when Share opens. The published renderer already did
// the routing and removed hidden sections. Don't read the DOM or external URLs.
export function viewStory(view: AtmoView, picture?: unknown): StoryDetails {
	const photos: string[] = [],
		links: string[] = [];
	for (const { item } of shown(view.sections)) {
		const { cardType, cardData } = item;
		const ref = cardType === 'image' && blobRef(cardData?.image);
		if (ref && !photos.includes(ref.cid) && photos.length < 4) photos.push(ref.cid);
		// The title as the stored card reads it. A feed card's name was read live, so it is left out.
		const title =
			cardType === 'link' && !LIVE.test(String(cardData?.href ?? ''))
				? label(cardData?.title, 80)
				: '';
		if (title && links.length < 3) links.push(title);
	}
	const found = viewMiniature(view.sections);
	const details =
		found &&
		openingDetails(
			found,
			view.title,
			view.description,
			printedIdentity(view.title, view.description)
		);
	// A Text masthead that only repeats the identity is no opening of its own.
	const opening = !!details && Object.keys(details).length > 0;
	const profile = view.sections.find((section) => section.type === 'profile');
	const prefix = `${CDN_URL}/img/avatar/plain/${view.did}/`;
	const avatar =
		typeof picture === 'string' && picture.startsWith(prefix) && picture.endsWith('@jpeg')
			? picture.slice(prefix.length, -5)
			: blobRef(picture)?.cid;
	return {
		theme: view.theme,
		description: view.description,
		photos,
		links,
		...(opening && details),
		// Only a picture the page itself shows, with or without an opening: never with Profile
		// Off, a hidden header, no profile at all, or Show picture off. Same rule as the stored card.
		...(showsIdentity(view.header, !!profile) &&
			!profile?.hidePicture &&
			avatar &&
			rasterCid.test(avatar) && { avatar })
	};
}

async function preview(src: string, signal: AbortSignal) {
	const response = await fetch(src, {
		credentials: 'omit',
		redirect: 'error',
		referrerPolicy: 'no-referrer',
		signal
	});
	if (!response.ok || Number(response.headers.get('Content-Length')) > 5_000_000) return;
	const blob = await response.blob();
	if (blob.size > 5_000_000 || !/^image\/(jpeg|png|webp)$/.test(blob.type)) return;
	return createImageBitmap(blob);
}

export async function pictures(
	site: PublishedWebsite,
	story: StoryDetails | undefined,
	signal: AbortSignal
) {
	const { did } = site;
	if (!validOwner(did)) return [];
	// The canonical OG URL can be on another origin. Its trust check is
	// independent of the validated owner and the CDN photo references.
	const src = publishedImage(site, location.origin);
	const load = (url: string) => preview(url, signal).catch(() => undefined);
	// The owner's explicit sharing image wins, and is never cropped.
	if (src && site.image && new URL(src).pathname.endsWith('@jpeg')) {
		const custom = await load(src);
		if (custom) return [custom];
	}
	const cids = story?.photos.length ? story.photos : story?.avatar ? [story.avatar] : [];
	const photos = await Promise.all(
		cids
			.slice(0, 4)
			.filter((cid) => /^b[a-z2-7]{20,100}$/.test(cid))
			.map((cid) => load(`${CDN_URL}/img/feed_thumbnail/plain/${did}/${cid}@jpeg`))
	);
	const usable = photos.filter((image): image is ImageBitmap => !!image);
	// This page does not show its profile or its picture. A generated card, also the versioned
	// one the page links, may be older and still carry them, so it never fills the frame.
	// Only an uploaded image (above) and the page's own photos may.
	if (site.view) {
		const profile = site.view.sections.find((section) => section.type === 'profile');
		if (!showsIdentity(site.view.header, !!profile) || profile?.hidePicture) return usable;
	}
	if (!src || usable.length || site.story || story?.links.length || site.view?.openGraphImage)
		return usable;
	// A partial save has no trustworthy local snapshot. The public route can
	// still supply a card, as can a published article with no static photos.
	const card = await load(src);
	return card ? [card] : [];
}

/** Load only the bounded opening window, keyed by owner raster CID. */
export async function gridPictures(did: string, story: StoryDetails, signal: AbortSignal) {
	const result = new Map<string, ImageBitmap>();
	const cards =
		story.media?.cards ??
		story.grid?.cells.map((cell) => cell.card) ??
		(story.rows && rowCards(story.rows));
	if (!validOwner(did) || (!cards && !story.split)) return result;
	const ids = new Set([
		story.avatar,
		...(cards ?? []).map((card) => ('image' in card ? card.image?.cid : undefined)),
		...(story.split ? splitImages(story.split) : [])
	]);
	await Promise.all(
		[...ids]
			.filter((cid): cid is string => !!cid && rasterCid.test(cid) && !isPhotoSlot(cid))
			.slice(0, 6)
			.map(async (cid) => {
				const image = await preview(
					`${CDN_URL}/img/feed_thumbnail/plain/${did}/${cid}@jpeg`,
					signal
				).catch(() => undefined);
				if (image) result.set(cid, image);
			})
	);
	return result;
}

type Context = CanvasRenderingContext2D;

// Wrap at words when possible, and at grapheme boundaries for long unbroken names.
function lines(
	ctx: Context,
	text: string,
	font: (size: number) => string,
	size: number,
	max: number,
	width = 920,
	role?: 'profile' | 'address'
) {
	const segments = new Intl.Segmenter();
	const chars = Array.from(
		segments.segment(
			text
				.slice(0, 512)
				.replace(/\p{Bidi_Control}/gu, '')
				.trim()
				.replace(/\s+/g, ' ')
		),
		({ segment }) => segment
	);
	for (; ; size -= 4) {
		ctx.font = font(size);
		const rows = [''];
		for (const char of chars) {
			const last = rows.length - 1;
			const next = rows[last] + char;
			if (ctx.measureText(next).width <= width) rows[last] = next;
			else {
				// Keep the separator visible when wrapping an address.
				const space =
					role === 'address'
						? Math.max(
								rows[last].lastIndexOf('/'),
								rows[last].lastIndexOf('-'),
								rows[last].lastIndexOf('.')
							)
						: next.lastIndexOf(' ');
				if (space > 0) rows[last] = next.slice(0, space + 1).trimEnd();
				rows.push(space > 0 ? next.slice(space + 1) : char);
				if (rows.length > max) break;
			}
		}
		if (rows.length <= max || size <= (role === 'profile' ? 56 : 36)) {
			if (rows.length > max)
				rows[max - 1] =
					Array.from(segments.segment(rows[max - 1]), ({ segment }) => segment)
						.slice(0, -2)
						.join('') + '…';
			return { size, rows: rows.slice(0, max), font: ctx.font };
		}
	}
}

function gallery(ctx: Context, images: ImageBitmap[], style: StoryStyle) {
	function photo(image: ImageBitmap, x: number, y: number, w: number, h: number, angle = 0) {
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(angle);
		const mount = angle ? 16 : 0;
		if (mount || style.shadow) {
			ctx.shadowColor = style.shadow === 'block' ? style.ink : '#0003';
			ctx.shadowBlur = style.shadow === 'block' ? 0 : 30;
			ctx.shadowOffsetY = 12;
			ctx.shadowOffsetX = style.shadow === 'block' ? 10 : 0;
			ctx.fillStyle = style.panel;
			ctx.beginPath();
			ctx.roundRect(-w / 2 - mount, -h / 2 - mount, w + mount * 2, h + mount * 2, style.radius);
			ctx.fill();
			ctx.shadowColor = 'transparent';
		}
		ctx.beginPath();
		ctx.roundRect(-w / 2, -h / 2, w, h, Math.max(0, style.radius - mount));
		ctx.clip();
		const scale = Math.max(w / image.width, h / image.height);
		const dw = image.width * scale,
			dh = image.height * scale;
		ctx.drawImage(image, -dw / 2, -dh / 2, dw, dh);
		ctx.restore();
	}
	if (images.length === 1) {
		const [image] = images;
		const scale = Math.min(940 / image.width, 720 / image.height);
		photo(image, 540, 887, image.width * scale, image.height * scale);
	} else if (style.scrapbook) {
		// Layered Scrapbook prints, in page order.
		photo(images[0], 350, 832, 510, 566, -0.085);
		photo(images[1], 756, images[2] ? 730 : 946, 408, 424, 0.095);
		if (images[2]) photo(images[2], 635, 1080, 424, 354, 0.055);
	} else {
		// A justified pair of rows, preserving the proportions of the opening photos.
		const rows = images.length < 3 ? [images] : [images.slice(0, 2), images.slice(2)];
		const height = rows.length === 1 ? 712 : 350;
		rows.forEach(([a, b], i) => {
			const y = 531 + height / 2 + i * (height + 12);
			if (!b) return photo(a, 540, y, 944, height);
			const ratio = a.width / a.height;
			const w = Math.round(
				932 * Math.max(0.33, Math.min(0.67, ratio / (ratio + b.width / b.height)))
			);
			photo(a, 68 + w / 2, y, w, height);
			photo(b, 1012 - (932 - w) / 2, y, 932 - w, height);
		});
	}
}

/** A vertical edition of the published site. */
export async function storyImage(href: string, website: PublishedWebsite, signal: AbortSignal) {
	const canvas = document.createElement('canvas');
	canvas.width = 1080;
	canvas.height = 1920;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas unavailable');
	const story =
		website.view?.did === website.did ? viewStory(website.view, website.avatar) : website.story;
	const style = storyStyle(story?.theme);
	const heading = (size: number) => `${style.heading} ${size}px ${style.titleFont}`;
	const body = (size: number) => `500 ${size}px ${style.bodyFont}`;
	const fonts = Promise.allSettled([
		document.fonts?.load(heading(100)),
		document.fonts?.load(body(48))
	]);
	const timeout = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
	const custom = website.image && publishedImage(website, location.origin)?.endsWith('@jpeg');
	const grid = !custom && story?.grid;
	const flow = !custom && story?.media;
	const listed = !custom && story?.rows;
	const panels = !custom && story?.split;
	const miniature = grid || flow || listed || panels;
	const media = miniature
		? await gridPictures(website.did, story!, timeout)
		: new Map<string, ImageBitmap>();
	const images = miniature ? [] : await pictures(website, story, timeout);
	const opening =
		grid ||
		(flow && availableMedia(flow, (cid) => media.has(cid))) ||
		(listed && availableRows(listed, (cid) => media.has(cid))) ||
		(panels && availableSplit(panels, (cid) => media.has(cid)));
	try {
		let timer: ReturnType<typeof setTimeout> | undefined;
		await Promise.race([fonts, new Promise((resolve) => (timer = setTimeout(resolve, 1200)))]);
		clearTimeout(timer);
		signal.throwIfAborted();
		paper(ctx, style);
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = style.ink;
		const url = new URL(href);
		const label = (url.host + url.pathname).replace(/\/$/, '');
		const name =
			website.title?.trim() ||
			(url.pathname === '/' ? url.hostname.split('.')[0] : url.pathname.split('/').pop()!);
		const text =
			style.casing === 'uppercase'
				? name.toUpperCase()
				: style.casing === 'lowercase'
					? name.toLowerCase()
					: name;
		// A failed row or Split opening never promotes links from elsewhere.
		const links =
			!opening && !listed && !panels && !images.length && story?.links.length ? story.links : [];
		const visual = opening || images.length || links.length;
		const avatar = opening && story?.avatar && media.get(story.avatar);
		const masthead =
			opening && 'panels' in opening && isMasthead(opening, name, story?.description, !!avatar);
		// Short grids leave room for the original stacked phone profile.
		const stacked = grid && grid.rows <= grid.columns * 1.25;
		const portrait = avatar ? (stacked ? 312 : 216) : 0;
		const side = avatar && !stacked;
		const width = opening ? column - (side ? portrait + 36 : 0) : 920;
		const title = lines(
			ctx,
			text,
			heading,
			grid && !stacked ? 96 : visual ? 116 : 166,
			visual ? 2 : 3,
			width,
			opening ? 'profile' : undefined
		);
		const description =
			story?.description &&
			lines(
				ctx,
				story.description,
				body,
				Math.min(title.size, grid && !stacked ? 40 : visual ? 42 : 52),
				visual ? 2 : 4,
				width
			);
		// Two long lines plus a bio still have to clear the top edge of the prints.
		if (images.length && description && title.rows.length > 1)
			title.size = Math.min(title.size, 76);
		const line = title.size * 1.08;
		const intro = description ? description.size * 1.3 * description.rows.length + 20 : 0;
		const address = opening
			? lines(ctx, label, body, 54, 2, column, 'address')
			: lines(ctx, label, body, 50, 2);
		const copy = title.rows.length * line + intro;
		const above = stacked && avatar ? portrait + 32 : 0;
		const profile = masthead ? 0 : above ? above + copy : Math.max(portrait, copy);
		const natural = (cid: string) => {
			const image = media.get(cid);
			return image && image.width / image.height;
		};
		const addressHeight = address.rows.length * 64;
		const layout =
			opening &&
			('panels' in opening
				? storySplitLayout(ctx, opening, profile, addressHeight, style, natural)
				: storyLayout(opening, profile, addressHeight, style, natural));
		const center = layout
			? layout.top + (profile + above) / 2
			: images.length
				? 343
				: links.length
					? 500
					: 800;
		const top = center - copy / 2;
		if (avatar) {
			ctx.save();
			ctx.beginPath();
			const y = above ? top - above : center - portrait / 2;
			ctx.roundRect(margin, y, portrait, portrait, style.avatarRound ? portrait / 2 : 0);
			ctx.clip();
			const edge = Math.min(avatar.width, avatar.height);
			ctx.drawImage(
				avatar,
				(avatar.width - edge) / 2,
				(avatar.height - edge) / 2,
				edge,
				edge,
				margin,
				y,
				portrait,
				portrait
			);
			ctx.restore();
		}
		if (opening) ctx.textAlign = 'left';
		const x = opening ? margin + column - width : 540;
		ctx.font = heading(title.size);
		if (!masthead) title.rows.forEach((row, i) => ctx.fillText(row, x, top + (i + 0.5) * line));
		if (opening && !masthead && style.rule) {
			const y = top + title.rows.length * line + 3;
			if (style.rule === 'double') {
				ctx.fillRect(x, y, width, 2);
				ctx.fillRect(x, y + 6, width, 2);
			} else if (style.rule === 'dashed') {
				ctx.fillStyle = style.secondary;
				for (let i = 0; i < width; i += 22) ctx.fillRect(x + i, y, Math.min(13, width - i), 4);
				ctx.fillStyle = style.ink;
			} else ctx.fillRect(x, y, width, 7);
		}
		if (description && !masthead) {
			ctx.font = description.font;
			description.rows.forEach((row, i) =>
				ctx.fillText(
					row,
					x,
					top + title.rows.length * line + 20 + (i + 0.5) * description.size * 1.3
				)
			);
		}
		ctx.textAlign = 'center';
		if (layout && 'boxes' in layout) await storySplit(ctx, layout, style, media, signal);
		else if (layout) await storyGrid(ctx, layout, style, media, signal);
		else if (images.length) gallery(ctx, images, style);
		else if (links.length) {
			links.forEach((link, i) => {
				const y = 975 + (i - (links.length - 1) / 2) * 178;
				ctx.beginPath();
				ctx.roundRect(110, y - 74, 860, 148, style.radius);
				ctx.fillStyle = style.panel;
				ctx.fill();
				ctx.lineWidth = style.border || 2;
				ctx.strokeStyle = style.ink;
				ctx.stroke();
				const row = lines(ctx, link, heading, 48, 1, 770);
				ctx.fillStyle = style.ink;
				ctx.fillText(row.rows[0], 540, y);
			});
		} else {
			ctx.fillStyle = style.accent;
			ctx.fillRect(444, top - 75, 192, 12);
		}
		ctx.font = address.font;
		ctx.fillStyle = style.ink;
		address.rows.forEach((row, i) =>
			ctx.fillText(
				row,
				540,
				layout ? layout.address + 32 + i * 64 : (visual ? 1370 : 1250) + i * 58
			)
		);
		return await new Promise<Blob>((resolve, reject) =>
			canvas.toBlob(
				(blob) => (blob ? resolve(blob) : reject(new Error('Export failed'))),
				'image/png'
			)
		);
	} finally {
		for (const image of media.values()) image.close();
		for (const image of images) image.close();
	}
}
