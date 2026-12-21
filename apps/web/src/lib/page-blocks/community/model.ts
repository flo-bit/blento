import { safeHttpUrl } from '@atmo-dev/kit/urls';
import type { Leaf } from '#lib/page/types.ts';

export const string = (v: unknown) => (typeof v === 'string' ? v : '');
const handle = /^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z](?:[a-z\d-]{0,61}[a-z\d])?$/i;

/** A handle is explicit: a bare domain is still an independent website. No discovery. */
export function destination(value: unknown) {
	const raw = string(value).trim();
	if (!raw || raw.length > 1500 || /[\s\\]/.test(raw)) return;
	if (raw.startsWith('@'))
		return handle.test(raw.slice(1))
			? `https://bsky.app/profile/${raw.slice(1).toLowerCase()}`
			: undefined;
	try {
		const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
		if (url.username || url.password || !url.hostname.includes('.') || !safeHttpUrl(url.href))
			return;
		return url.href;
	} catch {
		return;
	}
}
export function postLink(value: unknown) {
	const href = destination(value);
	const match =
		href &&
		/^https?:\/\/(?:www\.)?bsky\.app\/profile\/([^/]+)\/post\/([a-z\d_-]{1,64})\/?(?:[?#].*)?$/i.exec(
			href
		);
	if (!match) return;
	const [, actor, key] = match;
	if (!handle.test(actor.replace(/^did:web:/, '')) && !/^did:plc:[a-z2-7]{24}$/.test(actor)) return;
	return {
		href: `https://bsky.app/profile/${actor}/post/${key}`,
		uri: `at://${actor}/app.bsky.feed.post/${key}`
	};
}
export function siteName(href: string) {
	const url = new URL(href);
	return (
		(url.host === 'bsky.app' && /^\/profile\/([^/]+)\/?$/.exec(url.pathname)?.[1]) ||
		url.hostname.replace(/^www\./, '')
	);
}
export function site(leaf: Leaf, index: number) {
	const data = leaf.item.cardData;
	const href = destination(data?.href);
	if (!href || leaf.item.cardType !== 'link') return;
	return {
		id: leaf.id,
		index,
		href,
		name: string(data.title).trim() || siteName(href),
		note: string(data.description),
		image: data.image as unknown
	};
}
export type Site = NonNullable<ReturnType<typeof site>>;

export const patterns = ['Solid', 'Stripes', 'Checks', 'Dusk', 'Dots', 'Rays'] as const;
export const fonts = ['Pixel', 'Mono', 'Bold', 'Serif', 'Italic'] as const;
export const borders = ['Bevel', 'Frame', 'Stitch', 'None'] as const;
export const stamps = {
	Star: '000010000000111000001110001111111110111111100011111000110001100100000100000000000',
	Heart: '000000000011000110111101111111111111111111111011111110001111100000111000000010000',
	Moon: '000111000001110000011100000011100000111100000011110001011111111001111110000111100',
	Cat: '000000000100000001110000011111111111111111111101111101111101111011111110001111100',
	None: '0'.repeat(81)
};
export const presets = [
	{
		name: 'Orbital',
		ink: '#fff2a2',
		paper: '#372095',
		second: '#745cff',
		pattern: 'Rays',
		font: 'Pixel',
		border: 'Bevel',
		art: stamps.Star
	},
	{
		name: 'Love mail',
		ink: '#7d104c',
		paper: '#ffcee2',
		second: '#fff1f7',
		pattern: 'Checks',
		font: 'Serif',
		border: 'Stitch',
		art: stamps.Heart
	},
	{
		name: 'Night owl',
		ink: '#ffffff',
		paper: '#111022',
		second: '#7642da',
		pattern: 'Dusk',
		font: 'Italic',
		border: 'Frame',
		art: stamps.Moon
	},
	{
		name: 'Modem',
		ink: '#182336',
		paper: '#ededf4',
		second: '#bdc3cf',
		pattern: 'Stripes',
		font: 'Mono',
		border: 'Bevel',
		art: stamps.Cat
	},
	{
		name: 'Sunspot',
		ink: '#381616',
		paper: '#ffb834',
		second: '#ff9934',
		pattern: 'Dots',
		font: 'Bold',
		border: 'Frame',
		art: stamps.Star
	},
	{
		name: 'Poolside',
		ink: '#122056',
		paper: '#a8d7ff',
		second: '#dcf1ff',
		pattern: 'Checks',
		font: 'Italic',
		border: 'Bevel',
		art: stamps.None
	}
] as const;
function choice<T extends string>(list: readonly T[], raw: unknown, fallback: T): T {
	return list.find((item) => item === raw) ?? fallback;
}
const color = (v: unknown, fallback: string) =>
	/^#[a-f\d]{6}$/i.test(string(v)) ? string(v) : fallback;
export function design(raw: unknown, index = 0) {
	const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const p = presets[index % presets.length];
	return {
		ink: color(d.ink, p.ink),
		paper: color(d.paper, p.paper),
		second: color(d.second, p.second),
		pattern: choice(patterns, d.pattern, p.pattern),
		font: choice(fonts, d.font, p.font),
		border: choice(borders, d.border, p.border),
		art: /^[01]{81}$/.test(string(d.art)) ? string(d.art) : p.art,
		size:
			typeof d.size === 'number' && Number.isInteger(d.size) && d.size >= 7 && d.size <= 19
				? d.size
				: 12
	};
}
export type Design = ReturnType<typeof design>;
export const designs = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const escape = (s: string) =>
	s
		.replaceAll('&', '&amp;')
		.replaceAll('"', '&quot;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;');
export function embed(href: string, name: string, png: string) {
	const url = destination(href);
	if (!url || !/^data:image\/png;base64,[a-z\d+/]+=*$/i.test(png)) return '';
	return `<a href="${escape(url)}"><img src="${png}" alt="${escape(name)}" width="88" height="31"></a>`;
}
