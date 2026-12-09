/**
 * Asset URLs of stored pages, and the archive of old builds' assets (planning/page-cache.md §9).
 * Dependency-free: vite.config.ts and the appended Worker code (scripts/append-render-queue.mjs)
 * import it too.
 *
 * **Absolute asset paths.** Kit writes asset URLs relative to the page by default (`../_app/…`
 * at `/p/<handle>`, `../../_app/…` one level deeper). A stored copy is served at more than one
 * depth: the site's not-found page answers every missing path, `/x` and `/a/b/c` alike. With
 * relative URLs it would load its scripts from the wrong place. `relative: false` writes
 * `/_app/…`, which resolves to the same URL a relative path resolved to on every host the Worker
 * serves: sites live at `/p/<handle>` on atmo.page and at `/` on subdomains and custom domains
 * (the Fly proxy forwards every path, `/_app/…` included), and Kit's `base` is empty everywhere.
 * So nothing a visitor loads changes; only the HTML does (hence `RENDER_VERSION` 2).
 *
 * **The archive.** Stored HTML names the `_app/immutable/*` files of the build that rendered it,
 * and Workers static assets keep only the current build. Every deploy uploads its immutable files
 * to the R2 bucket `ASSETS_ARCHIVE` (`scripts/archive-assets.mjs`). A request for an immutable file
 * the current build does not have reaches the Worker (static assets answer the others first) and
 * is served from there.
 */
export const KIT_PATHS = { relative: false } as const;

export const IMMUTABLE_PREFIX = '/_app/immutable/';

const TYPES: Record<string, string> = {
	js: 'text/javascript; charset=utf-8',
	mjs: 'text/javascript; charset=utf-8',
	css: 'text/css; charset=utf-8',
	json: 'application/json',
	map: 'application/json',
	svg: 'image/svg+xml',
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
	avif: 'image/avif',
	ico: 'image/x-icon',
	woff: 'font/woff',
	woff2: 'font/woff2',
	ttf: 'font/ttf',
	otf: 'font/otf',
	wasm: 'application/wasm',
	txt: 'text/plain; charset=utf-8'
};

/** The content type by file extension (R2 objects are uploaded without one). */
export function contentType(path: string): string {
	const extension = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? '';
	return TYPES[extension] ?? 'application/octet-stream';
}

/** The R2 key of an immutable asset path (`/_app/immutable/x.js` → `_app/immutable/x.js`). */
export function archiveKey(pathname: string): string | undefined {
	if (!pathname.startsWith(IMMUTABLE_PREFIX)) return undefined;
	const rest = pathname.slice(IMMUTABLE_PREFIX.length);
	// File names Vite writes: no traversal, no encoded separators.
	if (!rest || !/^[A-Za-z0-9._\-/]+$/.test(rest) || rest.split('/').some((s) => !s || s === '..'))
		return undefined;
	return pathname.slice(1);
}

interface ArchiveBucket {
	get(key: string): Promise<{ body: ReadableStream; httpEtag?: string } | null>;
}

/**
 * Serves `request` from the current build, or from the archive when the current build does not
 * have that immutable file. `current` is the Worker's own fetch.
 */
export async function serveArchived(
	request: Request,
	bucket: ArchiveBucket | undefined,
	current: () => Promise<Response>
): Promise<Response> {
	const { pathname } = new URL(request.url);
	const key = archiveKey(pathname);
	if (!key || !bucket || (request.method !== 'GET' && request.method !== 'HEAD')) return current();
	const response = await current();
	if (response.status !== 404) return response;
	let object: Awaited<ReturnType<ArchiveBucket['get']>>;
	try {
		object = await bucket.get(key);
	} catch (error) {
		console.error('asset archive read failed', key, error);
		return response;
	}
	if (!object) return response;
	const headers = new Headers({
		'content-type': contentType(key),
		'cache-control': 'public, max-age=31536000, immutable',
		'x-atmo-asset': 'archive'
	});
	if (object.httpEtag) headers.set('etag', object.httpEtag);
	return new Response(request.method === 'HEAD' ? null : object.body, { status: 200, headers });
}
