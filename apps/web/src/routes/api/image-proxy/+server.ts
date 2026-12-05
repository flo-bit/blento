import { error } from '@sveltejs/kit';
import { parseSafeUrl } from '$lib/helpers/ssrf';

const RASTER_TYPES = new Map([
	['image/png', 'png'],
	['image/jpeg', 'jpg'],
	['image/gif', 'gif'],
	['image/webp', 'webp'],
	['image/avif', 'avif'],
	['image/bmp', 'bmp']
]);
const IMAGE_CSP =
	"default-src 'none'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox";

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
		const response = await fetch(target, { redirect: 'manual' });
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

		const blob = await response.blob();

		return new Response(blob, {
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
