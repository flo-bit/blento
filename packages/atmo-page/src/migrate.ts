/**
 * The migration mapping: one pure function from a repository's legacy `app.blento.*` records to
 * `page.atmo.site/self` plus its `page.atmo.page` records.
 *
 * - Pure and deterministic: the same input gives the same output, including record keys and node
 *   ids. No network, no clock, no randomness.
 * - Used twice (decision 54): to read a site that has not been migrated yet, and to write it on the
 *   next save. A writer stores the pages first and `site/self` last.
 * - Nothing is uploaded or resolved here. What a later write step still has to do (upload an
 *   external image, re-upload a blob, resolve a handle) is returned in `todo`.
 */
import type { GenericUri, Nsid, ResourceUri } from '@atcute/lexicons';
import { extensionType, type ExtensionName } from './extensions.ts';
import { toColor } from './palette.ts';
import {
	PAGE,
	SITE,
	type Node,
	type NodeStyle,
	type Page,
	type Site,
	type Theme
} from './types.ts';

export interface LegacyRecord {
	uri: string;
	cid?: string;
	value: Record<string, unknown>;
}

/** The legacy records of one repository, as returned by `listRecords`. */
export interface LegacyRepo {
	did: string;
	/** `app.blento.card` */
	cards?: LegacyRecord[];
	/** `app.blento.section` */
	sections?: LegacyRecord[];
	/** `app.blento.node` (experimental; replaces a page's cards and sections when present) */
	nodes?: LegacyRecord[];
	/** `app.blento.page` */
	pages?: LegacyRecord[];
	/** `site.standard.publication`; only `blento.self` is read, as the older home of page settings */
	publications?: LegacyRecord[];
}

export type Todo =
	/** Download the image, upload it as a blob and store it at `field` of the node. */
	| { kind: 'uploadImage'; page: string; node: string; field: string; url: string }
	/** Upload the same bytes again with an `image/*` type, then store a `page.atmo.content#image`. */
	| { kind: 'reuploadBlob'; page: string; node: string; field: string; mimeType: string }
	/** Replace the handle in this AT URI with the account's DID. */
	| { kind: 'resolveHandle'; page: string; node: string; field: string; uri: string };

export interface Note {
	page: string;
	node?: string;
	cardType?: string;
	message: string;
}

export interface MigratedRecord<T> {
	uri: string;
	value: T;
}

export interface Migration {
	/** Written last; its presence marks the site as migrated. */
	site: MigratedRecord<Site>;
	/** Home page first. */
	pages: (MigratedRecord<Page> & { legacyPage: string })[];
	todo: Todo[];
	/** Everything that could not be carried over exactly. */
	notes: Note[];
	/** Cards whose type has no mapping. Must be empty before anything is written. */
	unmapped: { uri: string; cardType: string }[];
}

const MAIN_PAGE = 'blento.self';
const GRID_COLUMNS = 8;
const DEFAULT_ACCENT = 'pink';
const DEFAULT_BASE = 'stone';
const BSKY_APPVIEW = 'https://public.api.bsky.app';
const IMAGE_MAX_BYTES = 10_000_000;

type Data = Record<string, unknown>;

// ---------------------------------------------------------------------------------------------
// Small helpers

const rkeyOf = (uri: string): string => uri.slice(uri.lastIndexOf('/') + 1);
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value.trim() !== '' ? value : undefined;
const int = (value: unknown): number | undefined =>
	typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined;
const bool = (value: unknown): boolean | undefined =>
	typeof value === 'boolean' ? value : undefined;

/** Drops undefined properties so output is stable and free of empty keys. */
function compact<T extends Data>(object: T): T {
	for (const key of Object.keys(object)) if (object[key] === undefined) delete object[key];
	return object;
}

function truncate(value: string | undefined, graphemes: number): string | undefined {
	if (value === undefined) return undefined;
	const chars = Array.from(value);
	return chars.length > graphemes ? chars.slice(0, graphemes - 1).join('') + '…' : value;
}

/** An absolute URI that passes Lexicon `uri` validation, or undefined. */
export function toUri(value: unknown): string | undefined {
	let text = str(value)?.trim();
	if (!text) return undefined;
	if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) {
		if (!/^[^\s/]+\.[^\s/]+/.test(text)) return undefined;
		text = `https://${text}`;
	}
	try {
		const url = new URL(text);
		if (/^https?:$/.test(url.protocol) && !url.hostname.includes('.')) return undefined;
		return /\s/.test(text) || text.length > 8000 ? url.href : text;
	} catch {
		return undefined;
	}
}

interface Blob {
	$type: 'blob';
	ref: { $link: string };
	mimeType: string;
	size: number;
}

function isBlob(value: unknown): value is Blob {
	const blob = value as Blob | undefined;
	return (
		blob?.$type === 'blob' &&
		typeof blob.ref?.$link === 'string' &&
		typeof blob.mimeType === 'string' &&
		typeof blob.size === 'number'
	);
}

const isImageBlob = (value: unknown): value is Blob =>
	isBlob(value) && value.mimeType.startsWith('image/') && value.size <= IMAGE_MAX_BYTES;

function aspectRatio(value: unknown): { width: number; height: number } | undefined {
	const ratio = value as { width?: unknown; height?: unknown } | undefined;
	const width = int(ratio?.width);
	const height = int(ratio?.height);
	return width && height && width > 0 && height > 0 ? { width, height } : undefined;
}

function datetime(value: unknown): string | undefined {
	const text = str(value);
	if (!text) return undefined;
	const time = Date.parse(text);
	return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

/** FNV-1a, 32 bit. Enough to derive stable keys; not a security boundary. */
function hash(text: string, seed: number): number {
	let h = (0x811c9dc5 ^ seed) >>> 0;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h;
}

const S32 = '234567abcdefghijklmnopqrstuvwxyz';

/**
 * A valid, stable TID for a migrated page: a timestamp on 1 January 2026 UTC plus an offset taken
 * from a hash of the repository and the legacy page key. Two tabs or a retried run produce the same
 * key, so a migration can never create a page twice.
 */
export function pageKey(did: string, legacyPage: string): string {
	const seed = `${did}/${legacyPage}`;
	const micros =
		BigInt(Date.UTC(2026, 0, 1)) * 1000n + BigInt(hash(seed, 1)) * 16n + BigInt(hash(seed, 2) & 15);
	let value = (micros << 10n) | BigInt(hash(seed, 3) & 1023);
	let out = '';
	for (let i = 0; i < 13; i++) {
		out = S32[Number(value & 31n)] + out;
		value >>= 5n;
	}
	return out;
}

// ---------------------------------------------------------------------------------------------
// Cards

/** A legacy card after the app's own version ladder, whatever record type it came from. */
interface Card {
	id: string;
	uri: string;
	type: string;
	data: Data;
	section?: string;
	color?: string;
	rotation?: number;
	wide: { x: number; y: number; width: number; height: number };
	narrow: { x: number; y: number; width: number; height: number };
	order: number;
	hideOnMobile?: boolean;
}

interface Context {
	did: string;
	page: string;
	todo: Todo[];
	notes: Note[];
	unmapped: { uri: string; cardType: string }[];
}

type Parts = Pick<
	Node,
	'content' | 'presentation' | 'fallback' | 'inputs' | 'generatedChildren' | 'children' | 'layout'
> & { style?: NodeStyle; preset?: string; kind?: 'container' };

const cell = (x: unknown, y: unknown, width: unknown, height: unknown, scale: number) => ({
	x: Math.max(0, (int(x) ?? 0) * scale),
	y: Math.max(0, (int(y) ?? 0) * scale),
	width: Math.max(1, (int(width) ?? 1) * scale),
	height: Math.max(1, (int(height) ?? 1) * scale)
});

function cardFromRecord(record: LegacyRecord, order: number): Card {
	const value = record.value;
	// The app's ladder: cards without a version use the older half-resolution grid.
	const scale = value.version ? 1 : 2;
	return {
		id: rkeyOf(record.uri),
		uri: record.uri,
		type: str(value.cardType) ?? 'text',
		data: (value.cardData && typeof value.cardData === 'object' ? value.cardData : {}) as Data,
		section: str(value.sectionId),
		color: str(value.color),
		rotation: int(value.rotation),
		wide: cell(value.x, value.y, value.w, value.h, scale),
		narrow: cell(value.mobileX, value.mobileY, value.mobileW, value.mobileH, scale),
		order,
		hideOnMobile: value.hideOnMobile === true
	};
}

/** Leaves of the experimental `app.blento.node` format carry the card fields inline. */
function cardFromNode(record: LegacyRecord, order: number): Card {
	const { $type: _type, cardType, ...data } = (record.value.content ?? {}) as Data;
	const layout = (record.value.layout ?? {}) as Data;
	const style = (record.value.style ?? {}) as Data;
	return {
		id: rkeyOf(record.uri),
		uri: record.uri,
		type: str(cardType) ?? 'text',
		data,
		section: str(record.value.parent),
		color: str(style.color),
		rotation: int(layout.rotation),
		wide: cell(layout.x, layout.y, layout.w, layout.h, 1),
		narrow: cell(layout.mobileX, layout.mobileY, layout.mobileW, layout.mobileH, 1),
		order
	};
}

const ext = (name: ExtensionName, fields: Data = {}) =>
	compact({ $type: extensionType(name), ...fields }) as unknown as Node['content'];

const repoRecords = (collection: string, limit?: number, name = 'main') => ({
	name,
	source: compact({
		$type: 'page.atmo.source.atproto#repoRecords' as const,
		collection: collection as Nsid,
		limit
	})
});

const OWNER = { $type: 'page.atmo.source.context#ownerDid' };

const authorFeed = (actor: unknown, limit: number) => ({
	name: 'main',
	source: {
		$type: 'page.atmo.source.atproto#query' as const,
		target: {
			$type: 'page.atmo.source.atproto#endpoint' as const,
			uri: BSKY_APPVIEW as GenericUri
		},
		method: 'app.bsky.feed.getAuthorFeed' as const,
		params: { actor, filter: 'posts_no_replies', limit }
	}
});

function link(card: Card, uriValue: unknown, title: string | undefined, ctx: Context): Parts {
	const uri = toUri(uriValue);
	if (!uri) {
		ctx.notes.push({
			page: ctx.page,
			node: card.id,
			cardType: card.type,
			message: `no usable link (${JSON.stringify(uriValue ?? null).slice(0, 80)}); kept as text`
		});
		return { content: { $type: 'page.atmo.content#text', text: title ?? card.type } };
	}
	return {
		content: compact({
			$type: 'page.atmo.content#link' as const,
			uri: uri as GenericUri,
			title: truncate(title, 300)
		})
	};
}

/** Stored link preview fields. External image URLs stay out of the record and go to `todo`. */
function preview(card: Card, content: Data, ctx: Context): void {
	const data = card.data;
	content.description = truncate(str(data.description), 3000);
	for (const [field, source] of [
		['image', data.image],
		['icon', data.favicon]
	] as const) {
		if (isImageBlob(source)) {
			content[field] = compact({ image: source, aspectRatio: aspectRatio(data.aspectRatio) });
			if (field === 'icon') delete (content[field] as Data).aspectRatio;
		} else if (isBlob(source)) {
			ctx.todo.push({
				kind: 'reuploadBlob',
				page: ctx.page,
				node: card.id,
				field: `content.${field}`,
				mimeType: source.mimeType
			});
		} else if (toUri(source)) {
			ctx.todo.push({
				kind: 'uploadImage',
				page: ctx.page,
				node: card.id,
				field: `content.${field}`,
				url: toUri(source)!
			});
		}
	}
	compact(content);
}

const TEXT_SIZES = ['lg', 'xl', '2xl', '3xl', '4xl', '5xl'];
const HEADING_SIZES = ['lg', '2xl', '4xl', '5xl'];

function textStyle(data: Data, sizes: string[], fallbackSize?: number): NodeStyle {
	const size = int(data.textSize) ?? fallbackSize;
	return compact({
		align: { left: 'start', center: 'center', right: 'end' }[str(data.textAlign) ?? ''],
		verticalAlign: str(data.verticalAlign),
		textSize: size === undefined ? undefined : sizes[Math.min(Math.max(size, 0), sizes.length - 1)]
	}) as NodeStyle;
}

function embed(card: Card, uriValue: unknown, provider: string | undefined, ctx: Context): Parts {
	const uri = toUri(uriValue);
	if (!uri) return link(card, uriValue, str(card.data.title), ctx);
	return {
		content: compact({
			$type: 'page.atmo.content#embed' as const,
			uri: uri as GenericUri,
			provider,
			title: truncate(str(card.data.title), 300)
		})
	};
}

/** `at://handle/…` URIs are valid but must become DID URIs before a write. */
function atUri(card: Card, value: unknown, field: string, ctx: Context): string | undefined {
	const uri = str(value);
	if (!uri || !/^at:\/\/[^/]+\/[^/]+\/[^/]+$/.test(uri)) return undefined;
	if (!uri.startsWith('at://did:')) {
		ctx.todo.push({ kind: 'resolveHandle', page: ctx.page, node: card.id, field, uri });
	}
	return uri;
}

const fallback = (title: string, uriValue?: unknown): Node['fallback'] =>
	compact({ title, uri: toUri(uriValue) as GenericUri | undefined });

function recordRef(card: Card, value: unknown, title: string, href: unknown, ctx: Context): Parts {
	const uri = atUri(card, value, 'content.uri', ctx);
	if (!uri) return link(card, href, str(card.data.label) ?? title, ctx);
	return {
		content: { $type: 'page.atmo.content#recordRef', uri: uri as ResourceUri },
		fallback: toUri(href) ? fallback(str(card.data.label) ?? title, href) : undefined
	};
}

/** A retired card type becomes a plain link card (decision 48). */
function retired(card: Card, uriValue: unknown, title: string, ctx: Context): Parts {
	ctx.notes.push({
		page: ctx.page,
		node: card.id,
		cardType: card.type,
		message: 'retired card type; kept as a link card'
	});
	return link(card, uriValue, str(card.data.label) ?? str(card.data.title) ?? title, ctx);
}

const linkList = (card: Card, items: { uri?: string; title?: string }[], wrap: boolean): Parts => ({
	kind: 'container',
	layout: compact({
		$type: 'page.atmo.layout#flow' as const,
		direction: wrap ? 'horizontal' : undefined,
		wrap: wrap || undefined
	}),
	children: items
		.filter((item) => item.uri)
		.map((item, index) => ({
			id: `${card.id}-${index + 1}`,
			kind: 'leaf',
			content: compact({
				$type: 'page.atmo.content#link' as const,
				uri: item.uri as GenericUri,
				title: item.title
			})
		}))
});

/** Giphy media URLs end in `/<id>/giphy.mp4`; the stored embed is the GIF's normal page. */
function giphyPage(url: unknown): string | undefined {
	const match = /giphy\.com\/media\/(?:[^/]+\/)*([A-Za-z0-9]+)\/[^/]+$/.exec(str(url) ?? '');
	return match ? `https://giphy.com/gifs/${match[1]}` : undefined;
}

/** Every legacy card type, including retired ones and the six that are no longer registered. */
export const cardMappers: Record<string, (card: Card, ctx: Context) => Parts | null> = {
	// --- Core content -------------------------------------------------------------------------
	link(card, ctx) {
		const parts = link(card, card.data.href, str(card.data.title), ctx);
		if ((parts.content as Data).$type !== 'page.atmo.content#link') return parts;
		preview(card, parts.content as Data, ctx);
		if (card.data.showBackgroundImage && (parts.content as Data).image) {
			parts.presentation = { $type: 'page.atmo.presentation#image' };
		}
		return parts;
	},
	image(card, ctx) {
		const data = card.data;
		const alt = str(data.alt);
		const href = toUri(data.href);
		const ratio = aspectRatio(data.aspectRatio);
		if (isImageBlob(data.image)) {
			const image = compact({ image: data.image, alt, aspectRatio: ratio });
			if (!href) return { content: { $type: 'page.atmo.content#image', ...image } };
			// A clickable image is a link shown as its image (decision 14).
			return {
				content: compact({
					$type: 'page.atmo.content#link' as const,
					uri: href as GenericUri,
					title: truncate(str(data.title), 300),
					image
				}),
				presentation: { $type: 'page.atmo.presentation#image' }
			};
		}
		if (isBlob(data.image)) {
			ctx.todo.push({
				kind: 'reuploadBlob',
				page: ctx.page,
				node: card.id,
				field: 'content.image',
				mimeType: data.image.mimeType
			});
			return {
				content: ext('rawImage', { image: data.image, alt, aspectRatio: ratio }),
				fallback: href ? fallback(str(data.title) ?? str(data.label) ?? 'Image', href) : undefined
			};
		}
		const url = toUri(data.image);
		if (url) {
			// An external image stays a link until a write step uploads it.
			ctx.todo.push({
				kind: 'uploadImage',
				page: ctx.page,
				node: card.id,
				field: 'content.image',
				url
			});
			return {
				content: compact({
					$type: 'page.atmo.content#link' as const,
					uri: (href ?? url) as GenericUri,
					title: truncate(str(data.title) ?? alt, 300)
				}),
				presentation: { $type: 'page.atmo.presentation#image' }
			};
		}
		ctx.notes.push({
			page: ctx.page,
			node: card.id,
			cardType: card.type,
			message: 'image card without an image; dropped'
		});
		return null;
	},
	text: (card) => ({
		content: {
			$type: 'page.atmo.content#text',
			text: str(card.data.text) ?? '',
			format: 'markdown'
		},
		style: textStyle(card.data, TEXT_SIZES)
	}),
	section: (card) => ({
		content: { $type: 'page.atmo.content#text', text: str(card.data.text) ?? '', format: 'plain' },
		presentation: { $type: 'page.atmo.presentation#heading' },
		style: textStyle(card.data, HEADING_SIZES, 1)
	}),
	'fluid-text'(card) {
		const scale = Math.round(parseFloat(String(card.data.fontSize)) * 100);
		return {
			content: {
				$type: 'page.atmo.content#text',
				text: str(card.data.text) ?? '',
				format: 'plain'
			},
			presentation: compact({
				$type: 'page.atmo.presentation#effect' as const,
				effect: 'fluid',
				scale: scale >= 1 && scale <= 100 ? scale : undefined
			})
		};
	},
	bigsocial(card, ctx) {
		const parts = link(card, card.data.href, str(card.data.title), ctx);
		parts.presentation = compact({
			$type: 'page.atmo.presentation#icon' as const,
			platform: str(card.data.platform)
		});
		return parts;
	},
	button(card, ctx) {
		const text = str(card.data.text) ?? 'Link';
		const uri = toUri(card.data.href);
		const parts: Parts = uri
			? link(card, uri, text, ctx)
			: { content: { $type: 'page.atmo.content#text', text } };
		if (!uri) {
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'button without a link; kept as text with the button presentation'
			});
		}
		parts.presentation = { $type: 'page.atmo.presentation#button' };
		return parts;
	},
	mapLocation(card, ctx) {
		const latitude =
			str(card.data.lat) ?? (typeof card.data.lat === 'number' ? `${card.data.lat}` : '');
		const longitude =
			str(card.data.lon) ?? (typeof card.data.lon === 'number' ? `${card.data.lon}` : '');
		if (!/^-?\d+(\.\d+)?$/.test(latitude) || !/^-?\d+(\.\d+)?$/.test(longitude)) {
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'map without coordinates; dropped'
			});
			return null;
		}
		const zoom = Math.round(parseFloat(String(card.data.zoom)));
		return {
			content: compact({
				$type: 'page.atmo.content#location' as const,
				latitude,
				longitude,
				name: truncate(str(card.data.name), 300),
				zoom: zoom >= 0 && zoom <= 22 ? zoom : undefined
			})
		};
	},

	// --- Embeds: the provider's normal page URL, never an iframe src --------------------------
	youtubeVideo: (card, ctx) =>
		embed(
			card,
			card.data.href ??
				(card.data.youtubeId && `https://www.youtube.com/watch?v=${card.data.youtubeId}`),
			'youtube',
			ctx
		),
	'spotify-list-embed'(card, ctx) {
		const { spotifyType, spotifyId } = card.data;
		const uri =
			str(spotifyType) && str(spotifyId)
				? `https://open.spotify.com/${spotifyType}/${spotifyId}`
				: card.data.href;
		return embed(card, uri, 'spotify', ctx);
	},
	'apple-music-embed'(card, ctx) {
		// Some records hold the whole pasted <iframe>; rebuild the public URL from the parsed parts.
		const { appleMusicStorefront: store, appleMusicType: type, appleMusicId: id } = card.data;
		const uri =
			str(store) && str(type) && str(id)
				? `https://music.apple.com/${store}/${type}/${id}`
				: card.data.href;
		return embed(card, uri, 'appleMusic', ctx);
	},
	'bandcamp-embed': (card, ctx) => embed(card, card.data.href, 'bandcamp', ctx),
	'soundcloud-embed': (card, ctx) => embed(card, card.data.href, 'soundcloud', ctx),
	'plyr-fm': (card, ctx) =>
		embed(card, str(card.data.href)?.replace('plyr.fm/embed/', 'plyr.fm/'), 'plyrfm', ctx),
	'plyr-fm-collection': (card, ctx) =>
		embed(card, str(card.data.href)?.replace('plyr.fm/embed/', 'plyr.fm/'), 'plyrfm', ctx),
	livestreamEmbed: (card, ctx) =>
		embed(
			card,
			str(card.data.href)?.replace('stream.place/embed/', 'stream.place/'),
			'streamplace',
			ctx
		),
	gif(card, ctx) {
		const uri = giphyPage(card.data.url);
		if (!uri) {
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'GIF card without a Giphy URL (unfinished upload); dropped'
			});
			return null;
		}
		return {
			content: compact({
				$type: 'page.atmo.content#embed' as const,
				uri: uri as GenericUri,
				provider: 'giphy',
				title: truncate(str(card.data.alt), 300)
			})
		};
	},
	// Unregistered: arbitrary pages in a frame. No provider, so allowlist renderers show a link.
	embed: (card, ctx) => embed(card, card.data.href, undefined, ctx),
	iframe: (card, ctx) => embed(card, card.data.href, undefined, ctx),

	// --- Atmosphere data: one exact record ----------------------------------------------------
	blueskyPost: (card, ctx) => recordRef(card, card.data.uri, 'Bluesky post', card.data.href, ctx),
	event: (card, ctx) => recordRef(card, card.data.uri, 'Event', card.data.href, ctx),
	'grain-gallery': (card, ctx) =>
		recordRef(card, card.data.galleryUri, 'Photo gallery', card.data.href, ctx),
	blueskyFeedGenerator: (card, ctx) =>
		recordRef(card, card.data.feed, 'Bluesky feed', card.data.href, ctx),

	// --- Atmosphere data: lists and Blento's own views ----------------------------------------
	publicationList: () => ({
		kind: 'container',
		preset: 'list',
		layout: { $type: 'page.atmo.layout#flow' },
		inputs: [repoRecords('site.standard.document')],
		generatedChildren: { input: 'main', binding: { $type: 'page.atmo.binding#documents' } }
	}),
	latestPost: (card, ctx) => ({
		content: ext('latestPost'),
		inputs: [authorFeed(OWNER, 2)],
		fallback: fallback(
			str(card.data.label) ?? 'Latest Bluesky post',
			`https://bsky.app/profile/${ctx.did}`
		)
	}),
	blueskyFeed(card, ctx) {
		const handle = str(card.data.handle);
		return {
			content: ext('blueskyFeed', { handle }),
			inputs: [authorFeed(handle ?? OWNER, 20)],
			fallback: fallback(
				str(card.data.label) ?? 'Bluesky posts',
				`https://bsky.app/profile/${handle ?? ctx.did}`
			)
		};
	},
	blueskyMedia: (card) => ({
		content: ext('blueskyMedia', {
			uri: toUri(card.data.href),
			image: card.data.image && typeof card.data.image === 'object' ? card.data.image : undefined,
			video: card.data.video && typeof card.data.video === 'object' ? card.data.video : undefined
		}),
		fallback: toUri(card.data.href)
			? fallback(str(card.data.label) ?? 'Bluesky post', card.data.href)
			: undefined
	}),
	atprotocollections: () => ({
		content: ext('atprotoCollections'),
		inputs: [
			{
				name: 'main',
				source: {
					$type: 'page.atmo.source.atproto#query',
					target: { $type: 'page.atmo.source.atproto#pds' },
					method: 'com.atproto.repo.describeRepo',
					params: { repo: OWNER }
				}
			}
		]
	}),
	statusphere: (card) => ({
		content: ext('statusphere', { emoji: str(card.data.emoji) }),
		inputs:
			card.data.mode === 'statusphere' ? [repoRecords('xyz.statusphere.status', 1)] : undefined
	}),
	bufoStatus: () => ({
		content: ext('bufoStatus'),
		inputs: [repoRecords('io.zzstoatzz.status.record', 1)]
	}),
	recentPopfeedReviews: () => ({
		content: ext('popfeedReviews'),
		inputs: [repoRecords('social.popfeed.feed.review')]
	}),
	rpgActor: () => ({ content: ext('rpgActor'), inputs: [repoRecords('actor.rpg.sprite', 1)] }),
	friends: (card) => ({
		content: ext('friends', {
			friends: Array.isArray(card.data.friends)
				? card.data.friends.filter(
						(friend) =>
							typeof friend === 'string' && /^(did:[a-z]+:\S+|[^\s:/]+\.[^\s:/]+)$/.test(friend)
					)
				: undefined
		})
	}),
	recentTealFMPlays: () => ({
		content: ext('tealfmPlays'),
		inputs: [repoRecords('fm.teal.alpha.feed.play')]
	}),
	recentRockskyPlays: () => ({
		content: ext('rockskyPlays'),
		inputs: [repoRecords('app.rocksky.scrobble')]
	}),
	upcomingEvents: () => ({
		content: ext('upcomingEvents'),
		inputs: [repoRecords('community.lexicon.calendar.event')]
	}),
	upcomingRsvps: () => ({
		content: ext('upcomingRsvps'),
		inputs: [repoRecords('community.lexicon.calendar.rsvp')]
	}),
	margin: (card) => ({
		content: ext('margin', {
			showBookmarks: bool(card.data.showBookmarks),
			showAnnotations: bool(card.data.showAnnotations),
			showHighlights: bool(card.data.showHighlights)
		}),
		inputs: [
			repoRecords('at.margin.bookmark', undefined, 'bookmarks'),
			repoRecords('at.margin.annotation', undefined, 'annotations'),
			repoRecords('at.margin.highlight', undefined, 'highlights')
		]
	}),
	sembleCollection: (card) => ({
		content: ext('sembleCollection', {
			handle: str(card.data.handle),
			rkey: str(card.data.collectionRkey)
		}),
		fallback: toUri(card.data.href)
			? fallback(str(card.data.label) ?? 'Semble collection', card.data.href)
			: undefined
	}),
	latestLivestream: (card) => ({
		content: ext('latestLivestream'),
		inputs: [repoRecords('place.stream.livestream', 3)],
		fallback: toUri(card.data.href) ? fallback('Livestream', card.data.href) : undefined
	}),
	germDM: () => ({
		content: ext('germDM'),
		inputs: [repoRecords('com.germnetwork.declaration', 1)]
	}),
	npmxLikes: () => ({ content: ext('npmxLikes'), inputs: [repoRecords('dev.npmx.feed.like')] }),
	'roomy-chat': (card) => ({
		content: ext('roomyChat', { spaceId: str(card.data.spaceId), roomId: str(card.data.roomId) }),
		fallback: toUri(card.data.href) ? fallback('Roomy chat', card.data.href) : undefined
	}),

	// --- Blento-only: toys and widgets --------------------------------------------------------
	'dino-game': () => ({ content: ext('dinoGame') }),
	tetris: () => ({ content: ext('tetris') }),
	clock: (card) => ({ content: ext('clock', { timezone: str(card.data.timezone) }) }),
	countdown: (card) => ({
		content: ext('countdown', { targetDate: datetime(card.data.targetDate) })
	}),
	// Retired; an event timer is a countdown, every other mode a clock.
	timer: (card) =>
		datetime(card.data.targetDate)
			? { content: ext('countdown', { targetDate: datetime(card.data.targetDate) }) }
			: { content: ext('clock', { timezone: str(card.data.timezone) }) },
	draw: (card) => ({
		content: ext('drawing', {
			strokes: str(card.data.strokesJson),
			viewBox: str(card.data.viewBox),
			strokeWidth: int(card.data.strokeWidth),
			locked: bool(card.data.locked)
		})
	}),
	vcard: (card) => ({
		content: ext('vcard', { vcard: str(card.data.vcard), displayName: str(card.data.displayName) })
	}),
	secretImage(card, ctx) {
		if (card.data.password !== undefined) {
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'plain-text password of an unfinished secret image not copied'
			});
		}
		return {
			content: ext('secretImage', {
				image: isBlob(card.data.encryptedImage) ? card.data.encryptedImage : undefined,
				preview: str(card.data.preview)
			})
		};
	},
	guestbook: (card, ctx) => ({
		content: ext('guestbook', { post: atUri(card, card.data.uri, 'content.post', ctx) }),
		fallback: toUri(card.data.href)
			? fallback(str(card.data.label) ?? 'Guestbook', card.data.href)
			: undefined
	}),
	video(card, ctx) {
		const nested = card.data.video as { video?: unknown; aspectRatio?: unknown } | undefined;
		const blob = isBlob(card.data.video) ? card.data.video : nested?.video;
		if (!isBlob(blob)) {
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'video card without a video; dropped'
			});
			return null;
		}
		return {
			content: ext('video', {
				video: blob,
				aspectRatio: aspectRatio(card.data.aspectRatio) ?? aspectRatio(nested?.aspectRatio)
			})
		};
	},

	// --- Blento-only: cards that read non-Atmosphere APIs -------------------------------------
	githubProfile(card) {
		const user = str(card.data.user);
		return {
			content: ext('githubProfile', { user }),
			fallback: fallback(user ? `${user} on GitHub` : 'GitHub', card.data.href)
		};
	},
	githubContributors(card) {
		const { owner, repo } = card.data;
		return {
			content: ext('githubContributors', {
				owner: str(owner),
				repo: str(repo),
				layout: str(card.data.layout),
				shape: str(card.data.shape)
			}),
			fallback: fallback(
				`${owner}/${repo} contributors`,
				card.data.href ?? `https://github.com/${owner}/${repo}`
			)
		};
	},
	lastfmProfile: (card) => lastfm('lastfmProfile', 'Last.fm profile', card),
	lastfmRecentTracks: (card) => lastfm('lastfmRecentTracks', 'Recently played on Last.fm', card),
	lastfmTopAlbums: (card) => lastfm('lastfmTopAlbums', 'Top albums on Last.fm', card),
	lastfmTopTracks: (card) => lastfm('lastfmTopTracks', 'Top tracks on Last.fm', card),
	listenbrainzNowPlaying: (card) => listenbrainz('listenbrainzNowPlaying', 'Now playing', card),
	listenbrainzRecentListens: (card) =>
		listenbrainz('listenbrainzRecentListens', 'Recent listens', card),
	rssFeed(card) {
		const feedUrl = toUri(card.data.href);
		const title = str(card.data.title);
		return {
			content: ext('rssFeed', {
				feedUrl,
				title,
				itemCount: int(card.data.itemCount),
				showDescription: bool(card.data.showDescription)
			}),
			fallback: feedUrl ? fallback(title ?? 'RSS feed', feedUrl) : undefined
		};
	},

	// --- Unregistered types still in storage --------------------------------------------------
	podcast: (card, ctx) => link(card, card.data.feedUrl, 'Podcast', ctx),
	blogroll: (card) =>
		linkList(
			card,
			(Array.isArray(card.data.links) ? (card.data.links as Data[]) : []).map((item) => ({
				uri: toUri(item?.url),
				title: str(item?.label)
			})),
			false
		),
	topEight: (card) =>
		linkList(
			card,
			(Array.isArray(card.data.handles) ? card.data.handles : [])
				.filter((handle): handle is string => typeof handle === 'string')
				.map((handle) => ({ uri: toUri(`https://bsky.app/profile/${handle}`), title: handle })),
			true
		),

	// --- Retired: kept as link cards (decision 48) --------------------------------------------
	blueskyProfile: (card, ctx) =>
		retired(card, `https://bsky.app/profile/${ctx.did}`, 'Bluesky profile', ctx),
	kichRecipe: (card, ctx) => retired(card, card.data.href, 'Recipe', ctx),
	kichRecipeCollection: (card, ctx) => retired(card, card.data.href, 'Recipe collection', ctx),
	kichCookingLog: (card, ctx) => retired(card, 'https://kich.io', 'Cooking log', ctx),
	listenbrainzTopAlbums: (card, ctx) => retired(card, card.data.href, 'Top albums', ctx),
	listenbrainzTopArtists: (card, ctx) => retired(card, card.data.href, 'Top artists', ctx),
	listenbrainzTopSongs: (card, ctx) => retired(card, card.data.href, 'Top songs', ctx),
	npmxLikesLeaderboard: (card, ctx) => retired(card, 'https://npmx.dev', 'npmx likes', ctx),
	producthunt: (card, ctx) => retired(card, card.data.linkHref, 'Product Hunt', ctx),
	'baserow-form': (card, ctx) => retired(card, card.data.href, 'Form', ctx),
	buttondown: (card, ctx) =>
		retired(
			card,
			str(card.data.username) && `https://buttondown.com/${card.data.username}`,
			'Newsletter',
			ctx
		),
	skyboard: (card, ctx) => retired(card, card.data.href, 'Skyboard', ctx),
	kickstarter: (card, ctx) => retired(card, card.data.href, 'Kickstarter', ctx),
	derakkumaBests: (card, ctx) => retired(card, card.data.href, 'Derakkuma bests', ctx),
	derakkumaCircle: (card, ctx) => retired(card, card.data.href, 'Derakkuma circle', ctx),
	derakkumaProfile: (card, ctx) => retired(card, card.data.href, 'Derakkuma profile', ctx),
	recentDerakkumaPlays: (card, ctx) => retired(card, card.data.href, 'Derakkuma plays', ctx),
	updatedBlentos: (card, ctx) => retired(card, 'https://blento.app', 'Recently updated sites', ctx)
};

function lastfm(name: ExtensionName, title: string, card: Card): Parts {
	const username = str(card.data.lastfmUsername);
	return {
		content: ext(name, {
			username,
			period: str(card.data.period),
			layout: name === 'lastfmTopAlbums' ? str(card.data.layout) : undefined
		}),
		fallback: fallback(
			title,
			card.data.href ?? (username && `https://www.last.fm/user/${username}`)
		)
	};
}

function listenbrainz(name: ExtensionName, title: string, card: Card): Parts {
	const username = str(card.data.username) ?? str(card.data.listenbrainzUsername);
	return {
		content: ext(name, { username }),
		fallback: fallback(
			title,
			card.data.href ?? (username && `https://listenbrainz.org/user/${username}`)
		)
	};
}

function cardStyle(card: Card): NodeStyle | undefined {
	const style: NodeStyle = {};
	if (card.color === 'base' || card.color === 'transparent' || card.color === 'accent') {
		style.surface = card.color;
	} else if (card.color) {
		const color = toColor(card.color);
		if (color) {
			style.surface = 'accent';
			style.color = color;
		}
	}
	if (card.rotation && Math.abs(card.rotation) <= 180) style.rotation = card.rotation;
	return style;
}

function cardToNode(card: Card, ctx: Context): Node | null {
	const mapper = Object.hasOwn(cardMappers, card.type) ? cardMappers[card.type] : undefined;
	if (!mapper) {
		ctx.unmapped.push({ uri: card.uri, cardType: card.type });
		return null;
	}
	const parts = mapper(card, ctx);
	if (!parts) return null;
	if (card.hideOnMobile) {
		ctx.notes.push({
			page: ctx.page,
			node: card.id,
			cardType: card.type,
			message: '`hideOnMobile` has no equivalent; the card shows in both arrangements'
		});
	}
	const { kind, style, ...rest } = parts;
	const merged = { ...cardStyle(card), ...style };
	return compact({
		id: card.id,
		kind: kind ?? 'leaf',
		label: truncate(str(card.data.label), 300),
		...rest,
		placement: {
			$type: 'page.atmo.placement#gridCell',
			default: card.narrow,
			wide: card.wide
		},
		style: Object.keys(merged).length ? merged : undefined
	}) as Node;
}

// ---------------------------------------------------------------------------------------------
// Pages and the site

interface PageSettings {
	record?: LegacyRecord;
	preferences: Data;
}

function gridSection(id: string, label: string | undefined, children: Node[]): Node {
	return compact({
		id,
		kind: 'container',
		preset: 'grid',
		label,
		layout: {
			$type: 'page.atmo.layout#grid',
			default: { columns: GRID_COLUMNS },
			wide: { columns: GRID_COLUMNS },
			rows: 'square'
		},
		children
	}) as Node;
}

function heroSection(id: string, data: Data, children: Node[]): Node {
	const title = str(data.title);
	return compact({
		id,
		kind: 'container',
		content: ext('hero', {
			title,
			subtitle: str(data.subtitle),
			badge: str(data.badge),
			buttonText: str(data.buttonText),
			buttonUri: str(data.buttonHref),
			showBadge: bool(data.showBadge),
			showSubtitle: bool(data.showSubtitle),
			showButton: bool(data.showButton)
		}),
		fallback: title ? fallback(title, data.buttonHref) : undefined,
		layout: { $type: 'page.atmo.layout#flow' },
		style: compact({
			align: { left: 'start', center: 'center', right: 'end' }[str(data.textAlign) ?? ''],
			verticalAlign: str(data.verticalAlign)
		}),
		children
	}) as Node;
}

const byPosition = (a: Card, b: Card) =>
	a.wide.y - b.wide.y || a.wide.x - b.wide.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function buildSections(
	repo: LegacyRepo,
	legacyPage: string,
	settings: PageSettings,
	ctx: Context
): Node[] {
	const onPage = (record: LegacyRecord) => (str(record.value.page) ?? MAIN_PAGE) === legacyPage;
	const nodeRecords = (repo.nodes ?? []).filter(onPage);

	let containers: { id: string; type: string; data: Data; label?: string; index: number }[];
	let cards: Card[];
	if (nodeRecords.length > 0) {
		// Experimental node records replace the page's cards and sections, as in the app.
		const ranked = [...nodeRecords].sort((a, b) =>
			String(a.value.rank) < String(b.value.rank)
				? -1
				: String(a.value.rank) > String(b.value.rank)
					? 1
					: 0
		);
		containers = ranked
			.filter((record) => record.value.kind === 'container')
			.map((record, index) => {
				const { $type: _type, containerType, ...data } = (record.value.content ?? {}) as Data;
				return { id: rkeyOf(record.uri), type: str(containerType) ?? 'grid', data, index };
			});
		cards = ranked.filter((record) => record.value.kind !== 'container').map(cardFromNode);
	} else {
		containers = (repo.sections ?? []).filter(onPage).map((record) => ({
			id: rkeyOf(record.uri),
			type: str(record.value.sectionType) ?? 'grid',
			data: (record.value.sectionData ?? {}) as Data,
			label: str(record.value.name),
			index: int(record.value.index) ?? 0
		}));
		cards = (repo.cards ?? []).filter(onPage).map(cardFromRecord);
	}
	containers.sort((a, b) => a.index - b.index || (a.id < b.id ? -1 : 1));

	// Cards without a section, or pointing at one that is gone, go to the first grid.
	const known = new Set(containers.map((container) => container.id));
	const home = containers.find((container) => container.type === 'grid')?.id;
	const grouped = new Map<string, Card[]>();
	for (const card of cards) {
		const target = card.section && known.has(card.section) ? card.section : (home ?? 'grid');
		grouped.set(target, [...(grouped.get(target) ?? []), card]);
	}
	if (grouped.has('grid') && !known.has('grid')) {
		containers.unshift({ id: 'grid', type: 'grid', data: {}, index: -1 });
	}
	if (containers.length === 0) containers.push({ id: 'grid', type: 'grid', data: {}, index: 0 });

	const sections: Node[] = [];
	const preferences = settings.preferences;
	const hidden = bool(preferences.hideProfileSection) ?? bool(preferences.hideProfile) ?? false;
	if (!hidden) {
		sections.push({
			id: 'profile',
			kind: 'leaf',
			preset: 'profile',
			content: { $type: 'page.atmo.content#profile' },
			presentation: {
				$type: 'page.atmo.presentation#profile',
				position: preferences.profilePosition === 'top' ? 'top' : 'side'
			}
		} as Node);
	}
	for (const container of containers) {
		const children = (grouped.get(container.id) ?? [])
			.sort(byPosition)
			.map((card) => cardToNode(card, ctx))
			.filter((node): node is Node => node !== null);
		if (container.type === 'grid') {
			sections.push(gridSection(container.id, container.label, children));
		} else if (container.type === 'hero') {
			sections.push(heroSection(container.id, container.data, children));
		} else {
			// A section type this mapping does not know keeps its cards in a plain stack.
			ctx.notes.push({
				page: ctx.page,
				node: container.id,
				message: `unknown section type ${container.type}; kept as a plain stack`
			});
			sections.push({
				id: container.id,
				kind: 'container',
				layout: { $type: 'page.atmo.layout#flow' },
				children
			} as Node);
		}
	}

	// Node ids are unique within a page; a clash between collections gets a stable suffix.
	const seen = new Set<string>();
	const dedupe = (nodes: Node[]) => {
		for (const node of nodes) {
			let id = node.id;
			for (let n = 2; seen.has(id); n++) id = `${node.id}-${n}`;
			node.id = id;
			seen.add(id);
			if (node.children) dedupe(node.children);
		}
	};
	dedupe(sections);
	return sections;
}

function themeOf(preferences: Data, style: Data | undefined): Theme {
	const colors = (style?.colors ?? {}) as Data;
	return {
		preset: 'classic-1',
		scheme: 'auto',
		accent: toColor(colors.accent) ?? toColor(preferences.accentColor) ?? toColor(DEFAULT_ACCENT)!,
		base: toColor(colors.base) ?? toColor(preferences.baseColor) ?? toColor(DEFAULT_BASE)!,
		bodyFont: { generic: 'sans' },
		headingFont: { generic: 'sans' },
		cardRadius: 'xl',
		buttonRadius: 'xl',
		surface: 'flat',
		density: 'normal'
	};
}

function latest(records: LegacyRecord[]): string | undefined {
	let max: string | undefined;
	for (const record of records) {
		const value = datetime(record.value.updatedAt);
		if (value && (!max || value > max)) max = value;
	}
	return max;
}

/**
 * Maps a repository's legacy Blento records to `page.atmo` records. Returns null when the
 * repository has nothing to migrate.
 */
export function migrate(repo: LegacyRepo): Migration | null {
	const { did } = repo;
	const pageRecords = new Map((repo.pages ?? []).map((record) => [rkeyOf(record.uri), record]));
	// Page settings live in app.blento.page/blento.self; older sites keep them in the publication.
	const main =
		pageRecords.get(MAIN_PAGE) ??
		(repo.publications ?? []).find((record) => rkeyOf(record.uri) === MAIN_PAGE);

	const keys = new Set<string>();
	for (const key of pageRecords.keys()) keys.add(key);
	for (const record of [...(repo.cards ?? []), ...(repo.sections ?? []), ...(repo.nodes ?? [])]) {
		keys.add(str(record.value.page) ?? MAIN_PAGE);
	}
	if (main) keys.add(MAIN_PAGE);
	if (keys.size === 0) return null;
	keys.delete(MAIN_PAGE);
	const legacyPages = [MAIN_PAGE, ...[...keys].sort()];

	const todo: Todo[] = [];
	const notes: Note[] = [];
	const unmapped: Migration['unmapped'] = [];
	const siteUri = `at://${did}/${SITE}/self`;
	const mainPreferences = ((main?.value.preferences as Data | undefined) ?? {}) as Data;
	const siteTheme = themeOf(mainPreferences, main?.value.style as Data | undefined);

	const usedPaths = new Set<string>(['/']);
	const pages = legacyPages.map((legacyPage) => {
		const record = legacyPage === MAIN_PAGE ? main : pageRecords.get(legacyPage);
		const preferences = ((record?.value.preferences as Data | undefined) ??
			mainPreferences) as Data;
		const ctx: Context = { did, page: legacyPage, todo, notes, unmapped };
		const sections = buildSections(repo, legacyPage, { record, preferences }, ctx);

		const page: Page = { $type: PAGE, site: siteUri as ResourceUri };
		if (legacyPage === MAIN_PAGE) {
			page.path = '/';
		} else {
			// Old subpages lived at /<handle>/<slug>; they keep the slug and get no navigation item.
			const slug = legacyPage.replace(/^blento\./, '').replace(/[^A-Za-z0-9._~-]+/g, '-') || 'page';
			let path = `/${slug}`;
			for (let n = 2; usedPaths.has(path); n++) path = `/${slug}-${n}`;
			usedPaths.add(path);
			page.path = path;
			page.title = truncate(str(record?.value.name), 128);
			page.description = truncate(str(record?.value.description), 3000);
			const theme = themeOf(preferences, record?.value.style as Data | undefined);
			if (
				theme.accent?.name !== siteTheme.accent?.name ||
				theme.base?.name !== siteTheme.base?.name
			) {
				page.theme = { accent: theme.accent, base: theme.base };
			}
			if (!record) {
				notes.push({ page: legacyPage, message: 'cards on a page without a page record' });
			}
		}
		page.preset = 'bento';
		page.sections = sections;
		const onPage = (r: LegacyRecord) => (str(r.value.page) ?? MAIN_PAGE) === legacyPage;
		page.updatedAt = latest(
			[...(repo.cards ?? []), ...(repo.sections ?? [])].filter(onPage)
		) as Page['updatedAt'];
		return {
			uri: `at://${did}/${PAGE}/${pageKey(did, legacyPage)}`,
			value: compact(page as unknown as Data) as unknown as Page,
			legacyPage
		};
	});

	const site: Site = { $type: SITE, home: pages[0].uri as ResourceUri };
	site.name = truncate(str(main?.value.name), 128);
	// An empty description is an explicit "none"; absent falls back to the Bluesky profile.
	site.description =
		typeof main?.value.description === 'string'
			? truncate(main.value.description, 3000)
			: undefined;
	if (isImageBlob(main?.value.icon)) site.icon = { image: main.value.icon };
	// Blento's own address is the host's URL, not the author's choice; only a custom domain is kept.
	const url = toUri(main?.value.url);
	if (url && !/^https?:\/\/([^/]*\.)?blento\.app(\/|$)/.test(url)) {
		site.canonicalUrl = url.replace(/\/+$/, '') as GenericUri;
	}
	site.theme = siteTheme;

	return {
		site: { uri: siteUri, value: compact(site as unknown as Data) as unknown as Site },
		pages,
		todo,
		notes,
		unmapped
	};
}
