import { parseSafeUrl } from './ssrf';

/**
 * Link previews for the editor: fetch a page and read its title, description, image and icon.
 *
 * A plain `fetch` plus a small meta-tag reader. `link-preview-js` 6 pins DNS through an `undici`
 * Agent, whose TLS connect uses `node:tls` options workerd does not implement, so every preview
 * failed on Workers with "fetch failed".
 *
 * Every hop (the link and each redirect) passes `parseSafeUrl` and must stay on the same host
 * (or its `www.` twin). Workers cannot resolve DNS before a fetch, so a public name that points
 * at a private address is left to Cloudflare's network, which does not route to it.
 */

export type LinkPreview = {
	url: string;
	title: string;
	description: string;
	images: string[];
	favicons: string[];
};

const MAX_REDIRECTS = 5;
const MAX_BYTES = 1024 * 1024;
const TIMEOUT_MS = 8_000;
const HTML_TYPES = new Set(['text/html', 'application/xhtml+xml']);

export class LinkPreviewError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

function sameSite(from: URL, to: URL) {
	const a = from.hostname;
	const b = to.hostname;
	return a === b || b === 'www.' + a || 'www.' + b === a;
}

/** Reads at most `limit` bytes of the body; a longer page is cut, not refused. */
async function readText(response: Response, limit: number): Promise<string> {
	const reader = response.body?.getReader();
	if (!reader) return '';
	const chunks: Uint8Array[] = [];
	let size = 0;
	while (size < limit) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value.byteLength + size > limit ? value.subarray(0, limit - size) : value);
		size += value.byteLength;
	}
	if (size >= limit) await reader.cancel().catch(() => {});
	const bytes = new Uint8Array(Math.min(size, limit));
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	const charset = /charset=([^;\s]+)/i.exec(response.headers.get('content-type') ?? '')?.[1];
	try {
		return new TextDecoder(charset?.replace(/["']/g, '') || 'utf-8').decode(bytes);
	} catch {
		return new TextDecoder().decode(bytes);
	}
}

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: '\u00a0'
};

function decodeEntities(text: string) {
	return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
		if (code[0] === '#') {
			const n =
				code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
			return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
		}
		return ENTITIES[code.toLowerCase()] ?? match;
	});
}

/** The attributes of every `<tag …>` in the document, names lowercased. */
export function tags(html: string, name: 'link' | 'meta'): Record<string, string>[] {
	const out: Record<string, string>[] = [];
	// `[^<>]` keeps every attempt within one tag, so a page full of unclosed tags stays linear.
	const tag = new RegExp(`<${name}\\b([^<>]*)>`, 'gi');
	const attr = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
	for (const [, body] of html.matchAll(tag)) {
		const attrs: Record<string, string> = {};
		for (const m of body.matchAll(attr)) {
			const key = m[1].toLowerCase();
			if (!(key in attrs)) attrs[key] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
		}
		out.push(attrs);
	}
	return out;
}

function absolute(href: string | undefined, base: URL): string | undefined {
	if (!href) return undefined;
	try {
		const url = new URL(href.trim(), base);
		return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
	} catch {
		return undefined;
	}
}

/** Reads the preview from a page's HTML; relative URLs resolve against `base`. */
export function parsePreview(html: string, base: URL): LinkPreview {
	// Meta tags belong in the head; ignore the body so a long page cannot add work or noise.
	const headEnd = html.search(/<\/head\s*>|<body\b/i);
	const head = headEnd === -1 ? html : html.slice(0, headEnd);

	const meta = new Map<string, string>();
	for (const attrs of tags(head, 'meta')) {
		const key = (attrs.property ?? attrs.name)?.toLowerCase();
		const content = attrs.content?.trim();
		if (key && content && !meta.has(key)) meta.set(key, content);
	}
	const titleTag = /<title\b[^<>]*>([^<]*)/i.exec(head)?.[1];

	const title = meta.get('og:title') ?? meta.get('twitter:title') ?? decodeEntities(titleTag ?? '');
	const description =
		meta.get('og:description') ?? meta.get('description') ?? meta.get('twitter:description') ?? '';
	const image = absolute(
		meta.get('og:image') ??
			meta.get('og:image:url') ??
			meta.get('og:image:secure_url') ??
			meta.get('twitter:image') ??
			meta.get('twitter:image:src'),
		base
	);

	const favicons: string[] = [];
	for (const attrs of tags(head, 'link')) {
		const rel = attrs.rel?.toLowerCase().split(/\s+/) ?? [];
		if (!rel.includes('icon') && !rel.includes('apple-touch-icon')) continue;
		const href = absolute(attrs.href, base);
		if (href && !favicons.includes(href)) favicons.push(href);
	}
	if (favicons.length === 0) favicons.push(new URL('/favicon.ico', base).href);

	return {
		url: base.href,
		title: title.replace(/\s+/g, ' ').trim(),
		description: description.replace(/\s+/g, ' ').trim(),
		images: image ? [image] : [],
		favicons
	};
}

/** Fetches `link` and reads its preview. Throws `LinkPreviewError` for refused or failed links. */
export async function fetchLinkPreview(
	link: string,
	fetcher: typeof fetch = fetch
): Promise<LinkPreview> {
	const { text, url } = await fetchPreviewDocument(link, fetcher);
	return parsePreview(text, url);
}

/** Shared by link previews and the editor's article discovery. Callers may further restrict
 * URLs and share one deadline across several documents, never bypass the default guards. */
export async function fetchPreviewDocument(
	link: string,
	fetcher: typeof fetch,
	options?: { allowed: (url: URL) => boolean; types: Set<string>; signal: AbortSignal }
) {
	let url: URL;
	try {
		url = parseSafeUrl(link);
	} catch (e) {
		throw new LinkPreviewError(e instanceof Error ? e.message : 'Invalid URL', 400);
	}
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	const signal = options ? AbortSignal.any([options.signal, timeout]) : timeout;

	for (let hop = 0; ; hop++) {
		if (options && !options.allowed(url)) throw new LinkPreviewError('URL is not allowed', 400);
		signal.throwIfAborted();
		const response = await fetcher(url, {
			redirect: 'manual',
			signal,
			headers: {
				accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
				'user-agent': 'Mozilla/5.0 (compatible; Blento link preview; +https://blento.app)'
			}
		});

		if (response.status >= 300 && response.status < 400) {
			await response.body?.cancel().catch(() => {});
			const location = response.headers.get('location');
			if (!location || hop >= MAX_REDIRECTS) {
				throw new LinkPreviewError('Too many redirects', 502);
			}
			let next: URL;
			try {
				next = parseSafeUrl(new URL(location, url).href);
			} catch {
				throw new LinkPreviewError('Redirect is not allowed', 400);
			}
			if (!sameSite(url, next)) throw new LinkPreviewError('Redirect is not allowed', 400);
			url = next;
			continue;
		}

		if (!response.ok) {
			await response.body?.cancel().catch(() => {});
			throw new LinkPreviewError('Link returned ' + response.status, 502);
		}

		const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
		if (!(options?.types ?? HTML_TYPES).has(type)) {
			await response.body?.cancel().catch(() => {});
			// Not a page (an image, a PDF…): nothing to read, but the link itself is fine.
			return { text: '', url, type };
		}
		return { text: await readText(response, MAX_BYTES), url, type };
	}
}
