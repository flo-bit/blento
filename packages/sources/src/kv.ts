/** A `SourceCache` over a Workers KV namespace (or anything with the same `get`/`put`). */
import type { CacheEntry, SourceCache } from './types.ts';

/** The part of a Workers `KVNamespace` this cache uses. */
export interface KvLike {
	get(key: string, type: 'json'): Promise<unknown>;
	put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

/** Workers KV refuses an `expirationTtl` below 60 seconds. */
export const KV_MIN_TTL = 60;

/**
 * Entries are stored as JSON under `prefix + key`. The lifetime the resolver asks for
 * (`freshness.maxAge`, within `minMaxAge` and one day) becomes the KV `expirationTtl`, raised to
 * KV's minimum of 60 seconds. KV may keep an entry a little longer, and is eventually
 * consistent across locations; the resolver checks `expiresAt` and the reader's own lifetime
 * on every hit, so a late entry is never served as fresh.
 *
 * Writes run in the background when `waitUntil` is given, so a render does not wait for them.
 */
export function kvCache(
	kv: KvLike,
	options: { prefix?: string; waitUntil?: (promise: Promise<unknown>) => void } = {}
): SourceCache {
	const prefix = options.prefix ?? '';
	return {
		get: async (key) => (await kv.get(prefix + key, 'json')) as CacheEntry | null,
		set: (key, entry, ttl) => {
			const write = kv.put(prefix + key, JSON.stringify(entry), {
				expirationTtl: Math.max(KV_MIN_TTL, Math.ceil(ttl))
			});
			if (!options.waitUntil) return write;
			options.waitUntil(write.catch(() => {}));
		}
	};
}
