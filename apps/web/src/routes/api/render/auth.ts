import { timingSafeEqual } from 'node:crypto';
import { isInternal } from '#lib/atmo/store/internal.ts';

/** The store's own queue consumer, or an admin with `X-Render-Secret`. */
export function allowed(request: Request, secret: string | undefined, internalOk: boolean) {
	if (internalOk && isInternal(request)) return true;
	const sent = new TextEncoder().encode(request.headers.get('X-Render-Secret') ?? '');
	const expected = new TextEncoder().encode(secret ?? '');
	return expected.length > 0 && sent.length === expected.length && timingSafeEqual(sent, expected);
}
