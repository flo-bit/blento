import type { Item } from './types.ts';

/** The only media reference in a static preview is an owner blob, never a URL. */
export const rasterCid = /^b[a-z2-7]{20,100}$/;
export function blobRef(value: unknown) {
	const blob = value as { $type?: unknown; ref?: { $link?: unknown }; mimeType?: unknown } | null;
	const cid = blob?.ref?.$link;
	if (blob?.$type !== 'blob' || typeof cid !== 'string' || !rasterCid.test(cid)) return;
	if (
		typeof blob.mimeType !== 'string' ||
		!/^image\/(png|jpeg|webp|gif|avif|heic|heif)$/.test(blob.mimeType)
	)
		return;
	return { cid };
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

/** Only carry fallback metadata on players that can actually use it. */
export function playerProvider({ cardType, cardData: data }: Item) {
	const provider = players.get(cardType);
	if (!provider || !data) return;
	if (provider === 'YouTube')
		return /^[a-zA-Z0-9_-]{11}$/.test(data.youtubeId) ? provider : undefined;
	if (provider === 'Video') {
		const video = data.video;
		return video?.$type === 'blob' &&
			/^video\//.test(video.mimeType) &&
			rasterCid.test(video.ref?.$link)
			? provider
			: undefined;
	}
	return typeof data.href === 'string' && data.href.startsWith('https://') ? provider : undefined;
}

/** A scheme needs a payload. Colons in titles like “Data: remix” are ordinary punctuation. */
export function playerTitle(value: unknown, limit = 52) {
	if (typeof value !== 'string') return '';
	const title = clean(plain(value.slice(0, 512)), 512);
	return /:\/\/|\b(?:https?|blob|data|at):\S/i.test(title)
		? ''
		: Array.from(title).slice(0, limit).join('');
}

/** Emoji have no glyphs in the card fonts; drop them instead of drawing boxes. */
export function clean(value: string | undefined, limit = 300): string {
	return Array.from(
		(value ?? '')
			.replace(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|\u{20E3}|[\u{1F3FB}-\u{1F3FF}]/gu, '')
			.replace(/[\p{Bidi_Control}]/gu, '')
			.replace(/[\p{Cc}\s]+/gu, ' ')
			.trim()
	)
		.slice(0, limit)
		.join('')
		.toWellFormed();
}

/** Markdown marks that would show as characters on the card. */
export function plain(value: string | undefined): string {
	return (value ?? '')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
		.replace(/(\*\*|__|\*|_|`|~~)(.+?)\1/g, '$2');
}

/** The end of a balanced `(…)` or `[…]` on one line, or -1. Bounded, never backtracks. */
function closing(source: string, start: number, open: string, close: string) {
	let depth = 0;
	for (let i = start; i < source.length && i < start + 2048; i++) {
		const char = source[i];
		if (char === '\n') return -1;
		if (char === '\\') i++;
		else if (char === open) depth++;
		else if (char === close && --depth === 0) return i;
	}
	return -1;
}

/** An address as the page would name it: an http(s) host, or nothing at all. */
function hostOnly(value: string) {
	if (!URL.canParse(value)) return '';
	const url = new URL(value);
	return /^https?:$/.test(url.protocol) && !url.username && !url.password
		? url.hostname.replace(/^www\./i, '')
		: '';
}

const SCHEME = /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s<>]*/gi;
// A scheme needs a payload: “Data: remix” is ordinary punctuation.
const OPAQUE = /\b(?:mailto|tel|sms|javascript|data|blob|file|vbscript|about):[^\s<>]+/gi;

/** Markdown and HTML reduced to the words a reader sees. A link keeps its label, an image and
 * a reference definition leave nothing, and no target, query, token or tag is ever copied.
 * An unterminated construct drops the rest of its line instead of printing a half address. */
function visibleWords(source: string, depth = 0): string {
	let out = '';
	const line = (from: number) => {
		const end = source.indexOf('\n', from);
		return end < 0 ? source.length : end;
	};
	for (let i = 0; i < source.length; i++) {
		const char = source[i];
		if (char === '\\' && i + 1 < source.length) {
			out += source[++i];
			continue;
		}
		const image = char === '!' && source[i + 1] === '[';
		if (image || char === '[') {
			const open = image ? i + 1 : i;
			const end = closing(source, open, '[', ']');
			if (end < 0) {
				if (image) i = line(i) - 1;
				else out += ' ';
				continue;
			}
			const next = source[end + 1];
			// A definition: `[id]: target "title"`. Nothing of it is content.
			if (
				!image &&
				next === ':' &&
				/^[ \t]{0,3}$/.test(source.slice(source.lastIndexOf('\n', i) + 1, i))
			) {
				i = line(i) - 1;
				continue;
			}
			let after = end;
			if (next === '(' || next === '[') {
				after = closing(source, end + 1, next, next === '(' ? ')' : ']');
				// Never guess where a broken target ends.
				if (after < 0) after = line(end) - 1;
			}
			if (!image && depth < 4) {
				const label = visibleWords(source.slice(open + 1, end), depth + 1);
				// Brackets with no target are ordinary punctuation.
				out += after === end ? `[${label}]` : label;
			}
			i = after;
			continue;
		}
		if (char === '<') {
			const tag =
				/^<([a-z][a-z0-9+.-]*:[^\s<>]{1,2000})>|^<\/?([a-z][a-z0-9-]*)\b[^>\n]{0,2000}>|^<!--[\s\S]{0,2000}?-->/i.exec(
					source.slice(i, i + 2100)
				);
			if (tag) {
				const name = tag[2]?.toLowerCase();
				let end = i + tag[0].length;
				// The page's sanitizer removes these with their content.
				if (name === 'script' || name === 'style' || name === 'template') {
					const close = source.toLowerCase().indexOf(`</${name}`, end);
					end = close < 0 ? source.length : line(close);
				}
				if (tag[1]) out += hostOnly(tag[1]);
				else out += ' ';
				i = end - 1;
				continue;
			}
			// An opened tag that never closes: its attributes may hold an address.
			if (/^<[a-z/!]/i.test(source.slice(i, i + 2))) {
				i = line(i) - 1;
				continue;
			}
		}
		out += char;
	}
	return out;
}

/** Printable text for a share image from a stored title, label or Markdown body. */
export function printable(value: unknown, limit = 300, input = 4096): string {
	if (typeof value !== 'string') return '';
	const words = visibleWords(value.slice(0, input))
		.replace(SCHEME, (address) => hostOnly(address))
		.replace(OPAQUE, '');
	return clean(plain(words), limit);
}
