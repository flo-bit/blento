import { isCounter, productOrigin, productPath, type Counter } from '../product.ts';
import { getPlatform } from './platform.ts';

export function recordProduct(origin: string, event: Counter | 'sign_in_complete') {
	try {
		if (origin !== productOrigin || (event !== 'sign_in_complete' && !isCounter(event))) return;
		getPlatform().env.PRODUCT_EVENTS?.writeDataPoint({ blobs: [event] });
	} catch {
		// Analytics Engine is optional. Do not retry or log request details.
	}
}

/** No body parsing, session restoration or lookups. A browser cannot send this
 * custom header cross-origin without a preflight. No-referrer may set Origin: null. */
export function productRequest(request: Request, url: URL) {
	const headers = request.headers;
	const origin = headers.get('origin');
	const event = headers.get('x-atmo-event');
	if (
		request.method !== 'POST' ||
		url.origin !== productOrigin ||
		request.url !== productOrigin + productPath ||
		headers.has('transfer-encoding') ||
		(request.body !== null && headers.get('content-length') !== '0') ||
		headers.has('cookie') ||
		headers.has('authorization') ||
		headers.has('referer') ||
		headers.get('sec-fetch-site') !== 'same-origin' ||
		(origin !== productOrigin && origin !== 'null') ||
		!isCounter(event)
	)
		return new Response(null, { status: 400 });
	recordProduct(url.origin, event);
	return new Response(null, { status: 204 });
}
