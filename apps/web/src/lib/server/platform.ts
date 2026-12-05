import { env, waitUntil } from 'cloudflare:workers';

/**
 * Cloudflare bindings for the current Worker. SvelteKit 3's Cloudflare adapter no longer puts
 * them on `event.platform`; they come from `cloudflare:workers` (and the global `caches`).
 * Bindings that are not configured (tests, local dev without them) read as `undefined`.
 */
export function getPlatform(): App.Platform {
	return {
		env: env as unknown as App.Platform['env'],
		ctx: { waitUntil },
		caches: (globalThis as unknown as { caches?: App.Platform['caches'] }).caches
	};
}
