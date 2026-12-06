import { error } from '@sveltejs/kit';
import { parseSafeUrl } from '#lib/helpers/ssrf.ts';

const RASTER_TYPES = new Map([
	['image/png', 'png'],
	['image/jpeg', 'jpg'],
	['image/gif', 'gif'],
	['image/webp', 'webp'],
	['image/avif', 'avif'],
	['image/bmp', 'bmp']
]);
const MAX_BYTES = 10 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10_000;
const IMAGE_CSP =
	"default-src 'none'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox";

/** Reads the body, or returns null as soon as it exceeds `limit` bytes. */
async function readLimited(response: Response, limit: number): Promise<ArrayBuffer | null> {
	if (Number(response.headers.get('content-length')) > limit) {
		await response.body?.cancel();
		return null;
	}
	const reader = response.body?.getReader();
	if (!reader) return new ArrayBuffer(0);
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > limit) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	const out = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out.buffer;
}

export async function GET({ url, locals }) {
	if (!locals.did) {
		throw error(401, 'Not authenticated');
	}

	const imageUrl = url.searchParams.get('url');
	if (!imageUrl) {
		throw error(400, 'No URL provided');
	}

	let target: URL;
	try {
		target = parseSafeUrl(imageUrl);
	} catch (e) {
		throw error(400, e instanceof Error ? e.message : 'Invalid URL');
	}

	try {
		// Never fetch a redirect destination that has not passed our SSRF policy.
		const response = await fetch(target, {
			redirect: 'manual',
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
		});
		if (response.status >= 300 && response.status < 400) {
			throw error(400, 'Image redirects are not allowed');
		}

		if (!response.ok) {
			throw error(response.status, 'Failed to fetch image');
		}

		const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
		const extension = contentType && RASTER_TYPES.get(contentType);
		if (!contentType || !extension) {
			throw error(400, 'Only raster images are allowed');
		}

		const body = await readLimited(response, MAX_BYTES);
		if (!body) {
			throw error(413, 'Image is too large');
		}

		return new Response(body, {
			headers: {
				'Content-Type': contentType,
				'Content-Disposition': `attachment; filename="image.${extension}"`,
				'X-Content-Type-Options': 'nosniff',
				'Content-Security-Policy': IMAGE_CSP,
				'Cache-Control': 'private, no-store'
			}
		});
	} catch (err) {
		if (err && typeof err === 'object' && 'status' in err) {
			throw err;
		}
		console.error('Error proxying image:', err);
		throw error(500, 'Failed to proxy image');
	}
}
