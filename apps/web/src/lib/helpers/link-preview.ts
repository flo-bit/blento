import { parseHTML, preview, type PreviewResult } from 'linkpeek';
import { parseSafeUrl } from './ssrf';

/**
 * Link previews for the editor: fetch a page and read its title, description, image and icon.
 *
 * A plain `fetch` loop; linkpeek reads the final page. `link-preview-js` 6 pins DNS through an
 * `undici` Agent, whose TLS connect uses `node:tls` options workerd does not implement, so every
 * preview failed on Workers with "fetch failed".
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

function toLinkPreview(page: PreviewResult, url: string): LinkPreview {
	return {
		url,
		title: page.title ?? '',
		description: page.description ?? '',
		images: page.image ? [page.image] : [],
		favicons: page.favicon ? [page.favicon] : []
	};
}

/** Reads the preview from a page's HTML; relative URLs resolve against `base`. */
export function parsePreview(html: string, base: URL): LinkPreview {
	return toLinkPreview(parseHTML(html, base.href), base.href);
}

/** Fetches `link` and reads its preview. Throws `LinkPreviewError` for refused or failed links. */
export async function fetchLinkPreview(
	link: string,
	fetcher: typeof fetch = fetch
): Promise<LinkPreview> {
	let url: URL;
	try {
		url = parseSafeUrl(link);
	} catch (e) {
		throw new LinkPreviewError(e instanceof Error ? e.message : 'Invalid URL', 400);
	}
	const signal = AbortSignal.timeout(TIMEOUT_MS);

	for (let hop = 0; ; hop++) {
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
		if (!HTML_TYPES.has(type)) {
			await response.body?.cancel().catch(() => {});
			// Not a page (an image, a PDF…): nothing to read, but the link itself is fine.
			return parsePreview('', url);
		}
		// linkpeek reads this response (no second request): at most MAX_BYTES, stopping at </head>,
		// in the charset from the header, a BOM or <meta charset>, with every HTML entity decoded.
		const page = await preview(url.href, { fetch: async () => response, maxBytes: MAX_BYTES });
		return toLinkPreview(page, url.href);
	}
}
