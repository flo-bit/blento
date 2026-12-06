import type { CacheEntry, SourceCache } from './types.ts';

/** A bounded in-memory cache: the oldest entry goes first. */
export function memoryCache(maxEntries = 500): SourceCache {
	const entries = new Map<string, CacheEntry>();
	return {
		get: (key) => entries.get(key),
		set: (key, entry) => {
			entries.delete(key);
			if (entries.size >= maxEntries) entries.delete(entries.keys().next().value!);
			entries.set(key, entry);
		}
	};
}
