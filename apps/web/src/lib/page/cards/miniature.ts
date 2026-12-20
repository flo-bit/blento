import { contrast, namedRamp, oklchTo8bit } from '@atmo-dev/kit/page-theme';
import type { Leaf } from '../types.ts';
import { blobRef, clean, plain, rasterCid } from '../share-content.ts';
import { readFrame, type ImageFrame } from '../image-frame.ts';
import { cameraKey, cameraOf } from './atlas/snapshot.ts';
import { brand, markColor } from './bigsocial/marks.ts';

type Picture = { cid: string };
export type MiniCard = {
	surface: 'base' | 'accent' | 'transparent';
	tint?: { fill: string; ink: string };
} & (
	| {
			kind: 'photo';
			image?: Picture;
			frame: ImageFrame;
			label: string;
			caption?: string;
			contain?: boolean;
	  }
	| {
			kind: 'player';
			provider: string;
			title: string;
			image?: Picture;
			face: 'video' | 'album' | 'vinyl' | 'artwork' | 'compact';
			artist?: string;
			edition?: string;
	  }
	| { kind: 'social'; platform: string; hex: string }
	| { kind: 'link'; image?: Picture; frame: ImageFrame; title: string; host: string }
	| { kind: 'map'; image?: Picture; label: string; watercolor: boolean }
	| { kind: 'clock'; face: 'stacked' | 'analog' | 'digital'; zone: string }
	| { kind: 'drawing'; cid?: string }
	| { kind: 'button'; text: string; filled: boolean }
	| {
			kind: 'text';
			text: string;
			heading: boolean;
			align: 'left' | 'center' | 'right';
			vertical: 'top' | 'center' | 'bottom';
	  }
	| { kind: 'fallback'; text: string }
);

const words = (value: unknown, limit = 60) =>
	typeof value === 'string' ? clean(plain(value.slice(0, 512)), limit) : '';

// A drawing is an SVG, not an image CDN blob. Retain only its ID to match
// bundled artwork. Never use a PDS address or accept SVG from the page.
function drawingId(src: string) {
	if (rasterCid.test(src)) return src;
	if (!URL.canParse(src)) return;
	const url = new URL(src);
	const cid = url.searchParams.get('cid');
	if (url.pathname === '/xrpc/com.atproto.sync.getBlob' && cid && rasterCid.test(cid)) return cid;
}

function tint(leaf: Leaf) {
	const swatch =
		namedRamp(leaf.item.color)?.[500] ??
		/--accent-500:(oklch\([^;]+\));/.exec(leaf.style ?? '')?.[1];
	if (!swatch) return;
	const rgb = oklchTo8bit(swatch);
	const fill = `rgb(${rgb.r},${rgb.g},${rgb.b})`;
	return { fill, ink: contrast(rgb, { r: 0, g: 0, b: 0 }) > 4.58 ? '#000000' : '#ffffff' };
}

const players = new Map([
	['youtubeVideo', 'YouTube'],
	['video', 'Video'],
	['plyr-fm', 'plyr.fm'],
	['plyr-fm-collection', 'plyr.fm'],
	['spotify-list-embed', 'Spotify'],
	['apple-music-embed', 'Apple Music'],
	['soundcloud-embed', 'SoundCloud'],
	['bandcamp-embed', 'Bandcamp']
]);

// The already credited release from MusicExample and homepage-music-credits.md.
// Match the exact canonical player, never the page, its title or the node id.
const demos = 'https://plyr.fm/embed/album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s';

/** A small static alternative to the view. No href, coordinates, live data or raw settings. */
export function miniCard(leaf: Leaf): MiniCard {
	const { item, body } = leaf;
	const data = item.cardData ?? {};
	const label = words(data.label, 32);
	const surface =
		item.color ??
		(item.cardType === 'section' || item.cardType === 'button' ? 'transparent' : 'base');
	const base: Pick<MiniCard, 'surface' | 'tint'> = {
		surface: surface === 'base' || surface === 'transparent' ? surface : 'accent',
		tint: tint(leaf)
	};
	const provider = players.get(item.cardType);
	if (provider) {
		const video = provider === 'YouTube' || provider === 'Video';
		const valid =
			provider === 'YouTube'
				? /^[a-zA-Z0-9_-]{11}$/.test(data.youtubeId)
				: provider === 'Video'
					? data.video?.$type === 'blob' &&
						/^video\//.test(data.video.mimeType) &&
						rasterCid.test(data.video.ref?.$link)
					: typeof data.href === 'string' && data.href.startsWith('https://');
		if (valid) {
			const face = video
				? 'video'
				: data.look === 'album' || data.look === 'vinyl' || data.look === 'artwork'
					? data.look
					: 'compact';
			const known = provider === 'plyr.fm' && data.href === demos;
			const title = label || words(leaf.media?.title || data.title, 52);
			const image = leaf.media?.image;
			const edition =
				item.cardType === 'plyr-fm-collection'
					? data.href.includes('/playlist/')
						? 'Playlist'
						: 'Album'
					: undefined;
			return {
				...base,
				kind: 'player',
				provider,
				face,
				title: /(?:https?|blob|data|at):/i.test(title) ? '' : title || (known ? 'demos' : ''),
				image: image && rasterCid.test(image.cid) ? image : undefined,
				edition: known ? '3 tracks · 12:39' : edition,
				...(known && { artist: 'David Hawk' })
			};
		}
	}
	switch (item.cardType) {
		case 'bigsocial':
			if (typeof data.platform === 'string' && brand(data.platform)?.svg)
				return {
					...base,
					kind: 'social',
					platform: data.platform,
					hex: markColor(data.platform, data.color)
				};
			break;
		case 'link': {
			const host = words(data.domain, 36).replace(/^www\./i, '');
			const title = words(data.title, 64);
			const image = blobRef(data.image);
			if (!title && !host && !image) break;
			return {
				...base,
				kind: 'link',
				image,
				frame: readFrame(data),
				title: title === data.domain || title === host ? '' : title,
				host
			};
		}
		case 'image':
			return { ...base, kind: 'photo', image: blobRef(data.image), frame: readFrame(data), label };
		case 'mapLocation': {
			const camera = cameraOf(data);
			if (!camera) break;
			const snapshot = data.mapSnapshot;
			return {
				...base,
				kind: 'map',
				label: label || words(data.name, 28),
				watercolor: camera.watercolor,
				image: snapshot?.key === cameraKey(camera) ? blobRef(snapshot.image) : undefined
			};
		}
		case 'clock':
			return {
				...base,
				kind: 'clock',
				face: data.look === 'analog' || data.look === 'stacked' ? data.look : 'digital',
				zone: words(data.timezone?.split?.('/').at(-1)?.replaceAll('_', ' '), 18)
			};
		case 'draw':
			return {
				...base,
				kind: 'drawing',
				cid: body.kind === 'image' ? drawingId(body.src) : undefined
			};
		case 'button':
			return {
				...base,
				kind: 'button',
				text: words(data.text, 48),
				filled: data.look === 'filled'
			};
		case 'section':
		case 'text': {
			const heading =
				item.cardType === 'section' || data.look === 'display' || /^\s*#/.test(data.text);
			return {
				...base,
				kind: 'text',
				heading,
				text: words(data.text, heading ? 65 : 120),
				align:
					data.textAlign === 'right'
						? 'right'
						: data.textAlign === 'center' || item.cardType === 'section'
							? 'center'
							: 'left',
				vertical:
					data.verticalAlign === 'bottom'
						? 'bottom'
						: data.verticalAlign === 'center' || item.cardType === 'section'
							? 'center'
							: 'top'
			};
		}
	}
	const text =
		label ||
		words(body.kind === 'fallback' ? body.title : data.title, 40) ||
		(item.cardType === 'blueskyPost' ? brand('bluesky')?.title : '');
	// Never retain an embed URL, query or path, even if it supplies the label.
	const url =
		!text && typeof data.href === 'string' && URL.canParse(data.href)
			? new URL(data.href)
			: undefined;
	const host = url && /^https?:$/.test(url.protocol) ? url.hostname : '';
	return { ...base, kind: 'fallback', text: (text || host).replace(/^www\./i, '').slice(0, 40) };
}
