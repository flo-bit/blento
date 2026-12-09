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
import { drawingBlob } from './drawing.ts';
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

/**
 * What a write step still has to do before the records are stored. `field` is a dotted path from
 * the node; the write step stores a `page.atmo.defs#image` (`{ image: blob }`, keeping `alt` and
 * `aspectRatio` if the task or node has them) there, or, for `content`, replaces the node's content
 * with a `page.atmo.content#image`.
 */
export type Todo =
	/**
	 * Get the image, upload it as a blob and store it at `field` of the node. `url` is either an
	 * `https:`/`http:` URL or a `data:image/(png|jpeg|gif|webp|svg+xml)` URL with a non-empty
	 * payload; nothing else is ever emitted. The write step decodes `data:` URLs locally and fetches
	 * `http(s)` URLs only through an SSRF-guarded image proxy: no private, loopback or link-local
	 * addresses (after DNS resolution and on every redirect), a size cap (10 MB, the lexicon's
	 * `maxSize`) and an `image/*` content type check. A URL that fails any check is skipped.
	 */
	| { kind: 'uploadImage'; page: string; node: string; field: string; url: string; alt?: string }
	/**
	 * A blob in the owner's repository (`cid`) stored with a non-image type (`mimeType`, in practice
	 * `application/xml` for SVGs). Uploading the same bytes again keeps the CID, and a PDS keeps the
	 * old type for a CID it already has, so the write step fetches the blob, changes the bytes so
	 * they get a new CID (for an SVG, append a trailing newline), uploads them with the right
	 * `Content-Type` (`image/svg+xml` for SVG) and stores the returned blob ref at `field`. The
	 * migrated node does not hold a blob there until then. `alt` and `aspectRatio` go with it.
	 */
	| {
			kind: 'reuploadBlob';
			page: string;
			node: string;
			field: string;
			cid: string;
			mimeType: string;
			alt?: string;
			aspectRatio?: { width: number; height: number };
	  }
	/**
	 * The site icon, a blob of the owner's repository stored with a non-image type (an SVG stored
	 * as `application/xml`): uploaded again as `reuploadBlob` does, and stored as `site.icon`.
	 * `page` and `node` are empty; the site record holds no icon until then.
	 */
	| { kind: 'reuploadIcon'; page: ''; node: ''; cid: string; mimeType: string }
	/** Replace the handle in this AT URI with the account's DID. */
	| { kind: 'resolveHandle'; page: string; node: string; field: string; uri: string }
	/** Upload this SVG, rendered from a drawing's strokes, with `Content-Type: image/svg+xml` (a
	 * PDS cannot detect SVG from the bytes and takes the type from the header; with any other type
	 * the pre-filled blob ref fails verification). The node already holds its blob reference (the
	 * CID of exactly these bytes), so nothing else changes. */
	| { kind: 'uploadDrawing'; page: string; node: string; field: string; cid: string; svg: string }
	/** Copy a video blob from a Bluesky post into a `page.atmo.card#video` on this node. `did` is
	 * always the page owner: videos from other accounts are never copied. */
	| { kind: 'copyVideo'; page: string; node: string; did: string; cid: string; mimeType: string };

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
/** The `tools.atmo` XRPC service (decision 55). */
export const TOOLS_ATMO = 'https://api.atmo.tools';
/** Contributors per `getGithubContributors` page: the method's maximum. */
export const CONTRIBUTORS_PAGE = 100;
/**
 * Contributors a card shows: every one GitHub lists (it lists at most 500), as blento.app did.
 * Five pages at most, each cached on its own.
 */
export const MAX_CONTRIBUTORS = 500;
/**
 * The dino game and tetris as DASL web tiles (decision 55). They are not published yet; these
 * record URIs are placeholders to replace with the real `ing.dasl.masl` records before any write.
 */
export const TILES = {
	dino: 'at://did:plc:257wekqxg4hyapkq6k47igmp/ing.dasl.masl/dino',
	tetris: 'at://did:plc:257wekqxg4hyapkq6k47igmp/ing.dasl.masl/tetris'
} as const;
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

export function truncate(value: string | undefined, graphemes: number): string | undefined {
	if (value === undefined) return undefined;
	const chars = Array.from(value);
	return chars.length > graphemes ? chars.slice(0, graphemes - 1).join('') + '…' : value;
}

/**
 * The schemes a migrated link, embed or fallback may hold. `data:text/vcard` is added only by the
 * vCard mapper. See "Safe link schemes" in the README.
 */
const LINK_SCHEMES = new Set(['https:', 'http:', 'mailto:', 'tel:']);

/**
 * An absolute `https:`, `http:`, `mailto:` or `tel:` URI that passes Lexicon `uri` validation, or
 * undefined. Every other scheme (`javascript:`, `data:`, `file:`, app schemes, …) is undefined.
 */
export function toUri(value: unknown): string | undefined {
	let text = str(value)?.trim();
	if (!text) return undefined;
	if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) {
		if (!/^[^\s/]+\.[^\s/]+/.test(text)) return undefined;
		text = `https://${text}`;
	}
	try {
		const url = new URL(text);
		if (!LINK_SCHEMES.has(url.protocol)) return undefined;
		if (/^https?:$/.test(url.protocol) && !url.hostname.includes('.')) return undefined;
		return /\s/.test(text) || text.length > 8000 ? url.href : text;
	} catch {
		return undefined;
	}
}

/** Schemes that never become a stored link, whatever card holds them. */
const BLOCKED_SCHEMES = new Set([
	'javascript',
	'data',
	'vbscript',
	'file',
	'blob',
	'view-source',
	'jar',
	'intent',
	'feed',
	'about',
	'filesystem'
]);

/**
 * An app link that is plain `scheme://host/rest`: a lowercase letter scheme, a host of letters,
 * digits, `.`, `_` and `-`, and a path, query or fragment of URL characters without another
 * scheme (`…javascript:`) or percent-encoding of one.
 */
const APP_LINK = /^([a-z][a-z0-9+.-]{0,31}):\/\/[a-z0-9._-]+(?:[/?#][\w\-./?#=&~+,@!$'()*;%]*)?$/i;

/**
 * A link card's URI with an app scheme (`bitchat://geohash/…`, `steam://run/1`), or undefined.
 * Stored only on `content#link` of a link card, so the card keeps what its author entered;
 * renderers show it as text and never navigate to it. An allowlist: only `scheme://host/…` with
 * nothing but URL characters, never a nested scheme, and never `javascript`, `data`, `vbscript`,
 * `file`, `blob`, `view-source`, `jar`, `intent`, `feed`, `about` or `filesystem`.
 */
export function appLinkUri(value: unknown): string | undefined {
	if (typeof value !== 'string' || value.length > 2000) return undefined;
	const match = APP_LINK.exec(value);
	const scheme = match?.[1].toLowerCase();
	if (!scheme || BLOCKED_SCHEMES.has(scheme) || LINK_SCHEMES.has(`${scheme}:`)) return undefined;
	// No second scheme anywhere after the first, plain or percent-encoded.
	const rest = value.slice(match![1].length + 3);
	let decoded = rest;
	try {
		decoded = decodeURIComponent(rest);
	} catch {
		return undefined;
	}
	if (/[a-z][a-z0-9+.-]*:/i.test(decoded)) return undefined;
	return value;
}

/** An `https:` or `http:` URL, or undefined. */
export const webUrl = (value: unknown): string | undefined => {
	const uri = toUri(value);
	return uri && /^https?:/i.test(uri) ? uri : undefined;
};

const DATA_IMAGE = /^data:image\/(png|jpeg|gif|webp|svg\+xml)(;[^,]*)?,\S/i;

/** A URL a write step may turn into an image blob (see `Todo`), or undefined. */
export function imageSource(value: unknown): string | undefined {
	const text = str(value)?.trim();
	if (text && /^data:/i.test(text)) return DATA_IMAGE.test(text) ? text : undefined;
	return webUrl(text);
}

interface Blob {
	$type: 'blob';
	ref: { $link: string };
	mimeType: string;
	size: number;
}

export function isBlob(value: unknown): value is Blob {
	const blob = value as Blob | undefined;
	return (
		blob?.$type === 'blob' &&
		typeof blob.ref?.$link === 'string' &&
		typeof blob.mimeType === 'string' &&
		typeof blob.size === 'number'
	);
}

export const isImageBlob = (value: unknown): value is Blob =>
	isBlob(value) && value.mimeType.startsWith('image/') && value.size <= IMAGE_MAX_BYTES;

export function aspectRatio(value: unknown): { width: number; height: number } | undefined {
	const ratio = value as { width?: unknown; height?: unknown } | undefined;
	const width = int(ratio?.width);
	const height = int(ratio?.height);
	return width && height && width > 0 && height > 0 ? { width, height } : undefined;
}

export function datetime(value: unknown): string | undefined {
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

/** The lexicon's bounds for `page.atmo.placement#cell`. */
const CELL_MAX = { x: 47, y: 10000, width: 48, height: 1000 };
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const cell = (x: unknown, y: unknown, width: unknown, height: unknown, scale: number) => ({
	x: clamp((int(x) ?? 0) * scale, 0, CELL_MAX.x),
	y: clamp((int(y) ?? 0) * scale, 0, CELL_MAX.y),
	width: clamp((int(width) ?? 1) * scale, 1, CELL_MAX.width),
	height: clamp((int(height) ?? 1) * scale, 1, CELL_MAX.height)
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

/** `limit`: as many records as the legacy card read (one `listRecords` page of up to 100). */
export const repoRecords = (collection: string, limit?: number, name = 'main') => ({
	name,
	source: compact({
		$type: 'page.atmo.source#repoRecords' as const,
		collection: collection as Nsid,
		limit
	})
});

export const OWNER = { $type: 'page.atmo.source#ownerDid' };

/** A public XRPC query, at the Bluesky AppView unless another origin is given. */
export const query = (method: string, params: Data, origin = BSKY_APPVIEW, name = 'main') => ({
	name,
	source: {
		$type: 'page.atmo.source#query' as const,
		target: { $type: 'page.atmo.source#endpoint' as const, uri: origin as GenericUri },
		method: method as Nsid,
		params: compact(params)
	}
});

export const authorFeed = (actor: unknown, limit: number, filter = 'posts_no_replies') =>
	query('app.bsky.feed.getAuthorFeed', { actor, filter, limit });

/** A list section: one input turned into generated children (decision 55: plain lists with an
 * item rendering hint, no per-card view types). */
export function list(
	input: ReturnType<typeof query> | ReturnType<typeof repoRecords>,
	binding: Data,
	maxItems?: number,
	fallbackNode?: Node['fallback']
): Parts {
	return {
		kind: 'container',
		preset: 'list',
		layout: { $type: 'page.atmo.layout#flow' },
		inputs: [input as Node['inputs'] extends (infer T)[] | undefined ? T : never],
		generatedChildren: compact({
			input: input.name,
			binding: compact(binding),
			maxItems
		}) as Node['generatedChildren'],
		fallback: fallbackNode
	};
}

export const items = (path: string, view?: string) => ({
	$type: 'page.atmo.binding#items' as const,
	path,
	view
});
export const records = (view?: string) => ({ $type: 'page.atmo.binding#records' as const, view });

/** One object from an input, for example a profile returned by a `tools.atmo` query. */
export const view = (input: ReturnType<typeof query>, fallbackNode?: Node['fallback']): Parts => ({
	content: { $type: 'page.atmo.content#view', input: input.name },
	inputs: [input as never],
	fallback: fallbackNode
});

/** The newest record of a collection in the page owner's repository. */
export const latestRecord = (collection: string, fallbackNode?: Node['fallback']): Parts => ({
	content: {
		$type: 'page.atmo.content#recordRef',
		context: { $type: 'page.atmo.source#latestRecord', collection: collection as Nsid }
	},
	fallback: fallbackNode
});

function link(
	card: Card,
	uriValue: unknown,
	title: string | undefined,
	ctx: Context,
	appScheme = false
): Parts {
	const uri = toUri(uriValue) ?? (appScheme ? appLinkUri(uriValue) : undefined);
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
			// The field stays empty until the write step has uploaded the bytes under a new CID.
			ctx.todo.push(
				compact({
					kind: 'reuploadBlob' as const,
					page: ctx.page,
					node: card.id,
					field: `content.${field}`,
					cid: source.ref.$link,
					mimeType: source.mimeType,
					aspectRatio: field === 'image' ? aspectRatio(data.aspectRatio) : undefined
				})
			);
		} else if (imageSource(source)) {
			ctx.todo.push({
				kind: 'uploadImage',
				page: ctx.page,
				node: card.id,
				field: `content.${field}`,
				url: imageSource(source)!
			});
		}
	}
	compact(content);
}

/** `presentation#icon.platform`'s known values. */
export const ICON_PLATFORMS: ReadonlySet<string> = new Set(
	`bluesky instagram youtube twitch discord linkedin github x tiktok mastodon tangled facebook kofi
telegram mail threads spotify reddit signal patreon pinterest soundcloud germ`.split(/\s+/)
);

export const TEXT_SIZES = ['lg', 'xl', '2xl', '3xl', '4xl', '5xl'];
export const HEADING_SIZES = ['lg', '2xl', '4xl', '5xl'];

function textStyle(data: Data, sizes: string[], fallbackSize?: number): NodeStyle {
	const size = int(data.textSize) ?? fallbackSize;
	return compact({
		align: { left: 'start', center: 'center', right: 'end' }[str(data.textAlign) ?? ''],
		verticalAlign: str(data.verticalAlign),
		textSize: size === undefined ? undefined : sizes[Math.min(Math.max(size, 0), sizes.length - 1)]
	}) as NodeStyle;
}

function embed(card: Card, uriValue: unknown, provider: string | undefined, ctx: Context): Parts {
	const uri = webUrl(uriValue);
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

export const fallback = (title: string, uriValue?: unknown): Node['fallback'] =>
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
export function giphyPage(url: unknown): string | undefined {
	const match = /giphy\.com\/media\/(?:[^/]+\/)*([A-Za-z0-9]+)\/[^/]+$/.exec(str(url) ?? '');
	return match ? `https://giphy.com/gifs/${match[1]}` : undefined;
}

/** Every legacy card type, including retired ones and the six that are no longer registered. */
export const cardMappers: Record<string, (card: Card, ctx: Context) => Parts | null> = {
	// --- Core content -------------------------------------------------------------------------
	link(card, ctx) {
		// A link card keeps an app link (`bitchat://…`) it cannot open, with its title and image.
		const parts = link(card, card.data.href, str(card.data.title), ctx, true);
		if ((parts.content as Data).$type !== 'page.atmo.content#link') return parts;
		preview(card, parts.content as Data, ctx);
		// An image still to upload counts: the write step fills `content.image` in later.
		const pending = ctx.todo.some(
			(task) => 'field' in task && task.node === card.id && task.field === 'content.image'
		);
		if (card.data.showBackgroundImage && ((parts.content as Data).image || pending)) {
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
			// A clickable image is a link shown as its image (decision 14). It has no title: with
			// `presentation#image`, a title is shown over the image (a link card with a background).
			return {
				content: compact({
					$type: 'page.atmo.content#link' as const,
					uri: href as GenericUri,
					image
				}),
				presentation: { $type: 'page.atmo.presentation#image' }
			};
		}
		if (isBlob(data.image)) {
			// A blob with a non-image type (SVG stored as XML). The write step uploads changed bytes
			// under a new CID; until then the node holds no blob.
			ctx.todo.push(
				compact({
					kind: 'reuploadBlob' as const,
					page: ctx.page,
					node: card.id,
					field: href ? 'content.image' : 'content',
					cid: data.image.ref.$link,
					mimeType: data.image.mimeType,
					alt,
					aspectRatio: ratio
				})
			);
			if (!href) {
				// Replaced as a whole by a `content#image` once uploaded.
				const title = truncate(str(data.title) ?? alt, 300);
				return { content: { $type: 'page.atmo.content#text', text: title ?? 'Image' } };
			}
			return {
				content: { $type: 'page.atmo.content#link' as const, uri: href as GenericUri },
				presentation: { $type: 'page.atmo.presentation#image' }
			};
		}
		const url = imageSource(data.image);
		if (url && !href && !/^https?:/i.test(url)) {
			// An embedded image without a link: the link target would be a data: URL.
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'embedded data: image without a link; dropped'
			});
			return null;
		}
		if (url) {
			// An external image stays a link until a write step uploads it.
			ctx.todo.push(
				compact({
					kind: 'uploadImage' as const,
					page: ctx.page,
					node: card.id,
					field: 'content.image',
					url,
					alt
				})
			);
			return {
				content: { $type: 'page.atmo.content#link' as const, uri: (href ?? url) as GenericUri },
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
		// For a platform the format does not list, the tile's colour goes with it, so a renderer
		// that does not know the platform still draws the tile.
		const platform = str(card.data.platform);
		const color = ICON_PLATFORMS.has(platform ?? '')
			? undefined
			: toColor(str(card.data.color)?.replace(/^#?/, '#'));
		parts.presentation = compact({
			$type: 'page.atmo.presentation#icon' as const,
			platform,
			color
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
				zoom: zoom >= 0 && zoom <= 22 ? zoom : undefined,
				openInMaps: card.data.linkToGoogleMaps ? true : undefined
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
	blueskyFeedGenerator(card, ctx) {
		// The feed's page on Bluesky, for renderers that do not show feed generators.
		const feed = /^at:\/\/([^/]+)\/app\.bsky\.feed\.generator\/([^/]+)$/.exec(
			str(card.data.feed) ?? ''
		);
		const href = card.data.href ?? (feed && `https://bsky.app/profile/${feed[1]}/feed/${feed[2]}`);
		return recordRef(card, card.data.feed, 'Bluesky feed', href, ctx);
	},

	// --- Atmosphere data: lists and exact records (decision 55) -------------------------------
	publicationList: () =>
		list(repoRecords('site.standard.document', 100), { $type: 'page.atmo.binding#documents' }),
	latestPost(card, ctx) {
		// The app's own ladder: a card saved before labels existed shows this one.
		if (card.data.label === undefined) {
			card.data = { ...card.data, label: 'My latest bluesky post' };
		}
		return list(
			authorFeed(OWNER, 2),
			items('feed', 'post'),
			1,
			fallback(str(card.data.label) ?? 'Latest Bluesky post', `https://bsky.app/profile/${ctx.did}`)
		);
	},
	blueskyFeed(card, ctx) {
		const handle = str(card.data.handle);
		return list(
			authorFeed(handle ?? OWNER, 20),
			items('feed', 'post'),
			undefined,
			fallback(
				str(card.data.label) ?? 'Bluesky posts',
				`https://bsky.app/profile/${handle ?? ctx.did}`
			)
		);
	},
	blueskyMedia(card, ctx) {
		// One media item the author picked from a post: static content, not a live list.
		const image = card.data.image as Data | undefined;
		const video = card.data.video as Data | undefined;
		const href = toUri(card.data.href) ?? `https://bsky.app/profile/${ctx.did}`;
		const imageUrl = webUrl(image?.fullsize) ?? webUrl(image?.thumb);
		if (imageUrl) {
			ctx.todo.push(
				compact({
					kind: 'uploadImage' as const,
					page: ctx.page,
					node: card.id,
					field: 'content.image',
					url: imageUrl,
					alt: truncate(str(image?.alt), 1000)
				})
			);
			return {
				content: { $type: 'page.atmo.content#link' as const, uri: href as GenericUri },
				presentation: { $type: 'page.atmo.presentation#image' }
			};
		}
		const playlist = /watch\/(did%3A[^/]+)\/([a-z0-9]+)\//.exec(str(video?.playlist) ?? '');
		const author = playlist && decodeURIComponent(playlist[1]);
		if (playlist && author === ctx.did) {
			ctx.todo.push({
				kind: 'copyVideo',
				page: ctx.page,
				node: card.id,
				did: author,
				cid: playlist[2],
				mimeType: 'video/mp4'
			});
		} else if (playlist) {
			// Only the owner's own videos are copied into their repository.
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: "another account's video; kept as a link"
			});
		}
		return link(card, href, str(video?.alt) ?? 'Video on Bluesky', ctx);
	},
	atprotocollections: (card, ctx) => ({
		content: { $type: 'page.atmo.card#collections' },
		inputs: [
			{
				name: 'main',
				source: {
					$type: 'page.atmo.source#query',
					target: { $type: 'page.atmo.source#pds' },
					method: 'com.atproto.repo.describeRepo',
					params: { repo: OWNER }
				}
			}
		],
		fallback: fallback('Atmosphere apps', `https://pdsls.dev/at://${ctx.did}`)
	}),
	statusphere(card) {
		// The app's own ladder: the old `title` is the label.
		if (str(card.data.title) && !str(card.data.label)) {
			card.data = { ...card.data, label: card.data.title };
		}
		return card.data.mode === 'statusphere'
			? latestRecord('xyz.statusphere.status')
			: {
					content: {
						$type: 'page.atmo.content#text',
						text: str(card.data.emoji) ?? '🙂',
						format: 'plain'
					},
					style: { align: 'center', verticalAlign: 'center', textSize: '5xl' }
				};
	},
	bufoStatus: () => latestRecord('io.zzstoatzz.status.record'),
	recentPopfeedReviews: (card, ctx) =>
		list(
			repoRecords('social.popfeed.feed.review', 100),
			records('cover'),
			undefined,
			fallback('Reviews on Popfeed', `https://popfeed.social/profile/${ctx.did}`)
		),
	rpgActor: (card, ctx) => ({
		content: {
			$type: 'page.atmo.content#recordRef',
			uri: `at://${ctx.did}/actor.rpg.sprite/self` as ResourceUri
		}
	}),
	friends(card, ctx) {
		const actors = (Array.isArray(card.data.friends) ? card.data.friends : []).filter(
			(friend): friend is string =>
				typeof friend === 'string' && /^(did:[a-z]+:\S+|[^\s:/]+\.[^\s:/]+)$/.test(friend)
		);
		if (actors.length > 25) {
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'more than 25 friends; only the first 25 kept (getProfiles limit)'
			});
		}
		if (!actors.length) {
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'friends card without accounts; dropped'
			});
			return null;
		}
		return list(
			query('app.bsky.actor.getProfiles', { actors: actors.slice(0, 25) }),
			items('profiles', 'profile')
		);
	},
	recentTealFMPlays: () => list(repoRecords('fm.teal.alpha.feed.play', 99), records('compact')),
	recentRockskyPlays: () => list(repoRecords('app.rocksky.scrobble', 99), records('compact')),
	upcomingEvents: () =>
		list(repoRecords('community.lexicon.calendar.event', 100), records('upcoming')),
	upcomingRsvps: () =>
		list(repoRecords('community.lexicon.calendar.rsvp', 100), records('upcoming')),
	margin(card) {
		// Three collections: one small list each, for the kinds the card showed.
		const kinds = (['bookmark', 'annotation', 'highlight'] as const).filter(
			(kind) => card.data[`show${kind[0].toUpperCase()}${kind.slice(1)}s`] !== false
		);
		return {
			kind: 'container',
			layout: { $type: 'page.atmo.layout#flow' },
			children: kinds.map((kind) => ({
				id: `${card.id}-${kind}s`,
				kind: 'container',
				...list(repoRecords(`at.margin.${kind}`, 100), records('compact'))
			})) as Node[]
		};
	},
	sembleCollection(card, ctx) {
		const handle = str(card.data.handle);
		const rkey = str(card.data.collectionRkey);
		const uri = handle && rkey ? `at://${handle}/network.cosmik.collection/${rkey}` : undefined;
		return recordRef(card, uri, 'Semble collection', card.data.href, ctx);
	},
	latestLivestream: (card) =>
		latestRecord(
			'place.stream.livestream',
			toUri(card.data.href) ? fallback('Livestream', card.data.href) : undefined
		),
	germDM(card, ctx) {
		// A link with the social-icon presentation; the card's label is its text.
		const title = str(card.data.label) ?? 'Message me on Germ';
		card.data = { ...card.data, label: undefined };
		const parts = link(card, `https://landing.ger.mx/newUser/web#${ctx.did}`, title, ctx);
		parts.presentation = { $type: 'page.atmo.presentation#icon', platform: 'germ' };
		return parts;
	},
	npmxLikes: () => list(repoRecords('dev.npmx.feed.like', 99), records('compact')),
	guestbook(card, ctx) {
		const uri = atUri(card, card.data.uri, 'inputs.0.source.params.uri', ctx);
		if (!uri) return link(card, card.data.href, str(card.data.label) ?? 'Guestbook', ctx);
		return list(
			query('app.bsky.feed.getPostThread', { uri, depth: 1 }),
			items('thread.replies', 'post'),
			undefined,
			toUri(card.data.href)
				? fallback(str(card.data.label) ?? 'Guestbook', card.data.href)
				: undefined
		);
	},

	// --- Removed (decisions 55–57) ------------------------------------------------------------
	'roomy-chat': (card, ctx) => removed(card, card.data.href, 'Roomy chat', ctx),
	secretImage(card, ctx) {
		// Dropped: the image must never become visible (decision 55).
		ctx.notes.push({
			page: ctx.page,
			node: card.id,
			cardType: card.type,
			message: 'secret image dropped (decision 55)'
		});
		return null;
	},
	lastfmProfile: (card, ctx) => lastfm(card, 'Last.fm profile', ctx),
	lastfmRecentTracks: (card, ctx) => lastfm(card, 'Recently played on Last.fm', ctx),
	lastfmTopAlbums: (card, ctx) => lastfm(card, 'Top albums on Last.fm', ctx),
	lastfmTopTracks: (card, ctx) => lastfm(card, 'Top tracks on Last.fm', ctx),

	// --- Tiles and atmo.page cards ------------------------------------------------------------
	'dino-game': () => tile(TILES.dino, 'Dino game'),
	tetris: () => tile(TILES.tetris, 'Tetris'),
	clock: (card) => ({
		content: compact({ $type: 'page.atmo.card#clock' as const, timezone: str(card.data.timezone) })
	}),
	countdown: (card) => ({
		content: compact({
			$type: 'page.atmo.card#countdown' as const,
			target: datetime(card.data.targetDate) as `${string}`
		}) as Node['content']
	}),
	// Retired; an event timer is a countdown, every other mode a clock.
	timer: (card, ctx) =>
		datetime(card.data.targetDate)
			? cardMappers.countdown(card, ctx)
			: cardMappers.clock(card, ctx),
	draw(card, ctx) {
		// An image now (decision 56): rendered once from the strokes, uploaded by the write step.
		const {
			svg,
			blob,
			aspectRatio: ratio
		} = drawingBlob(str(card.data.strokesJson), str(card.data.viewBox));
		ctx.todo.push({
			kind: 'uploadDrawing',
			page: ctx.page,
			node: card.id,
			field: 'content.image',
			cid: blob.ref.$link,
			svg
		});
		return {
			content: { $type: 'page.atmo.content#image', image: blob, aspectRatio: ratio },
			presentation: { $type: 'page.atmo.presentation#image', invertInDark: true }
		} as Parts;
	},
	vcard(card, ctx) {
		// A core link (decision 56): the contact card travels in the link itself.
		const text = str(card.data.vcard);
		const title = str(card.data.displayName) ?? 'Contact';
		if (!text) return { content: { $type: 'page.atmo.content#text', text: title } };
		// The only data: URI the mapping writes; built here, since `toUri` refuses data: URIs.
		return {
			content: {
				$type: 'page.atmo.content#link',
				uri: `data:text/vcard;charset=utf-8,${encodeURIComponent(text)}` as GenericUri,
				title: truncate(title, 300)
			}
		};
	},
	video(card, ctx) {
		const nested = card.data.video as { video?: unknown; aspectRatio?: unknown } | undefined;
		const blob = isBlob(card.data.video) ? card.data.video : nested?.video;
		if (!isBlob(blob) || !blob.mimeType.startsWith('video/')) {
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'video card without a video; dropped'
			});
			return null;
		}
		return {
			content: compact({
				$type: 'page.atmo.card#video' as const,
				video: blob,
				aspectRatio: aspectRatio(card.data.aspectRatio) ?? aspectRatio(nested?.aspectRatio)
			}) as Node['content']
		};
	},

	// --- Non-Atmosphere APIs through tools.atmo (decision 55) ---------------------------------
	githubProfile(card, ctx) {
		const user = str(card.data.user);
		if (!user) return link(card, card.data.href, 'GitHub', ctx);
		return view(
			query('tools.atmo.api.getGithubProfile', { user }, TOOLS_ATMO),
			fallback(`${user} on GitHub`, card.data.href ?? `https://github.com/${user}`)
		);
	},
	githubContributors(card, ctx) {
		const owner = str(card.data.owner);
		const repo = str(card.data.repo);
		if (!owner || !repo) return link(card, card.data.href, 'GitHub contributors', ctx);
		return list(
			query(
				'tools.atmo.api.getGithubContributors',
				{ owner, repo, limit: CONTRIBUTORS_PAGE },
				TOOLS_ATMO
			),
			items('contributors', card.data.layout === 'cinema' ? 'cinema' : 'profile'),
			MAX_CONTRIBUTORS,
			fallback(
				`${owner}/${repo} contributors`,
				card.data.href ?? `https://github.com/${owner}/${repo}`
			)
		);
	},
	listenbrainzNowPlaying(card, ctx) {
		const user = listenbrainzUser(card);
		if (!user) return link(card, card.data.href, 'Now playing', ctx);
		return view(
			query('tools.atmo.api.getListenbrainzNowPlaying', { user }, TOOLS_ATMO),
			fallback('Now playing', card.data.href ?? `https://listenbrainz.org/user/${user}`)
		);
	},
	listenbrainzRecentListens(card, ctx) {
		const user = listenbrainzUser(card);
		if (!user) return link(card, card.data.href, 'Recent listens', ctx);
		return list(
			// As many as the legacy card read.
			query('tools.atmo.api.getListenbrainzRecentListens', { user, limit: 50 }, TOOLS_ATMO),
			items('listens', 'compact'),
			undefined,
			fallback('Recent listens', card.data.href ?? `https://listenbrainz.org/user/${user}`)
		);
	},
	rssFeed(card, ctx) {
		const url = webUrl(card.data.href);
		if (!url) {
			ctx.notes.push({
				page: ctx.page,
				node: card.id,
				cardType: card.type,
				message: 'RSS card without a feed URL (unfinished); dropped'
			});
			return null;
		}
		const limit = Math.min(Math.max(int(card.data.itemCount) ?? 5, 1), 50);
		return list(
			query('tools.atmo.api.getRssFeed', { url, limit }, TOOLS_ATMO),
			items('items', card.data.showDescription === false ? 'compact' : 'card'),
			limit,
			fallback(str(card.data.title) ?? 'RSS feed', url)
		);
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

/** Removed card types keep a plain link card (decisions 55 and 57). */
function removed(card: Card, uriValue: unknown, title: string, ctx: Context): Parts {
	ctx.notes.push({
		page: ctx.page,
		node: card.id,
		cardType: card.type,
		message: `removed card type ${card.type}; kept as a link card`
	});
	return link(card, uriValue, str(card.data.label) ?? title, ctx);
}

/** Last.fm locked its API (decision 57): a link to the profile. */
function lastfm(card: Card, title: string, ctx: Context): Parts {
	const user = str(card.data.lastfmUsername);
	return removed(card, card.data.href ?? (user && `https://www.last.fm/user/${user}`), title, ctx);
}

function listenbrainzUser(card: Card): string | undefined {
	return str(card.data.username) ?? str(card.data.listenbrainzUsername);
}

/** A DASL web tile (decision 55). The fallback links to the tile's page on atmo apps. */
function tile(uri: string, title: string): Parts {
	const [, did, , rkey] = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(uri)!;
	return {
		content: { $type: 'page.atmo.content#tile', uri: uri as ResourceUri },
		fallback: fallback(title, `https://apps.atmo.tools/app/${did}/${rkey}`)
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

/** A card as the editor holds it: the legacy `Item` shape (grid cells already in 8 columns). */
export interface EditorCard {
	id: string;
	cardType: string;
	cardData?: Record<string, unknown>;
	color?: string;
	rotation?: number;
	x: number;
	y: number;
	w: number;
	h: number;
	mobileX: number;
	mobileY: number;
	mobileW: number;
	mobileH: number;
}

/**
 * One card through the same mapping as `migrate()`: the node an editor stores for a card it
 * created or changed, plus what the write step still has to do for it. `node` is null when the
 * card cannot be stored yet (an image card without an image, a map without coordinates) or its
 * type has no mapping. `page` only labels the tasks and notes.
 */
export function cardNode(
	card: EditorCard,
	owner: { did: string; page?: string }
): { node: Node | null; todo: Todo[]; notes: Note[] } {
	const ctx: Context = {
		did: owner.did,
		page: owner.page ?? MAIN_PAGE,
		todo: [],
		notes: [],
		unmapped: []
	};
	// A type without a mapping is never stored from the editor.
	if (!Object.hasOwn(cardMappers, str(card.cardType) ?? 'text')) {
		return { node: null, todo: [], notes: [] };
	}
	const node = cardToNode(
		{
			id: card.id,
			uri: `at://${owner.did}/app.blento.card/${card.id}`,
			type: str(card.cardType) ?? 'text',
			// A copy: some mappers replace `data`, none may touch the editor's object.
			data: { ...(card.cardData ?? {}) },
			color: str(card.color),
			rotation: int(card.rotation),
			wide: cell(card.x, card.y, card.w, card.h, 1),
			narrow: cell(card.mobileX, card.mobileY, card.mobileW, card.mobileH, 1),
			order: 0
		},
		ctx
	);
	return { node, todo: ctx.todo, notes: ctx.notes };
}

/** True for the placeholder tile URIs in `TILES`, which must never be written to a repository. */
export function isPlaceholderTile(uri: unknown): boolean {
	return typeof uri === 'string' && (Object.values(TILES) as string[]).includes(uri);
}

/** Fields that hold the main link of a card type this mapping does not know. */
const LINK_FIELDS = ['href', 'url', 'link', 'embedUrl', 'bandcampUrl', 'boothUrl'];

/**
 * A card type this mapping does not know (a third-party card). It keeps its cell: a link card
 * when it has a web link, otherwise an empty card of the same size. It is still reported in
 * `unmapped`, so nothing is written for it.
 */
function unknownCard(card: Card): Parts {
	const field = LINK_FIELDS.find((key) => /^https?:\/\//i.test(str(card.data[key])?.trim() ?? ''));
	const uri = field ? webUrl(card.data[field]) : undefined;
	if (uri) {
		return {
			content: compact({
				$type: 'page.atmo.content#link' as const,
				uri: uri as GenericUri,
				title: truncate(str(card.data.title) ?? str(card.data.name), 300)
			})
		};
	}
	// The legacy box had the card's colour, else the base surface.
	return {
		content: { $type: 'page.atmo.content#text', text: '', format: 'plain' },
		style: card.color ? undefined : { surface: 'base' }
	};
}

function cardToNode(card: Card, ctx: Context): Node | null {
	const mapper = Object.hasOwn(cardMappers, card.type) ? cardMappers[card.type] : undefined;
	if (!mapper) ctx.unmapped.push({ uri: card.uri, cardType: card.type });
	const parts = mapper ? mapper(card, ctx) : unknownCard(card);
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

const stale = new WeakMap<LegacyRepo, boolean>();

/**
 * The legacy page a record is on. Cards from before pages existed have no `page`: they are the
 * main page of a site that was never saved again. Once a site has cards with a page, the app no
 * longer reads the old ones (they were left behind by the first save), so they are on no page.
 */
function pageOf(repo: LegacyRepo, record: LegacyRecord): string | undefined {
	const page = str(record.value.page);
	if (page) return page;
	if (!stale.has(repo)) {
		stale.set(
			repo,
			[...(repo.cards ?? []), ...(repo.nodes ?? [])].some((card) => str(card.value.page))
		);
	}
	return stale.get(repo) ? undefined : MAIN_PAGE;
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

const byPosition = (a: Card, b: Card) =>
	a.wide.y - b.wide.y || a.wide.x - b.wide.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function buildSections(
	repo: LegacyRepo,
	legacyPage: string,
	settings: PageSettings,
	ctx: Context
): Node[] {
	const onPage = (record: LegacyRecord) => pageOf(repo, record) === legacyPage;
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
			// Dropped (decision 56); its cards stay, in a grid of their own.
			ctx.notes.push({
				page: ctx.page,
				node: container.id,
				message: 'hero section dropped (decision 56); its cards kept in a grid'
			});
			if (children.length) sections.push(gridSection(container.id, container.label, children));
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
		const key = pageOf(repo, record);
		if (key !== undefined) keys.add(key);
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
		const onPage = (r: LegacyRecord) => pageOf(repo, r) === legacyPage;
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
	const icon = main?.value.icon;
	if (isImageBlob(icon)) site.icon = { image: icon };
	else if (isBlob(icon) && icon.size <= IMAGE_MAX_BYTES) {
		// Stored with a non-image type: uploaded again by the write step, shown by CID until then.
		todo.push({
			kind: 'reuploadIcon',
			page: '',
			node: '',
			cid: icon.ref.$link,
			mimeType: icon.mimeType
		});
	}
	// Blento's own address is the host's URL, not the author's choice; only a custom domain is kept.
	const url = webUrl(main?.value.url);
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
