/**
 * `@blento/sources/legacy`: the resolver for the old `app.blento.source` shapes, which `apps/web`
 * uses until it reads `page.atmo` everywhere. Kept apart so the main entry point does not depend
 * on `@blento/schema`; delete this folder together with `@blento/schema`.
 *
 * Originally: `@blento/sources` — resolve a node's declarative `Source` into typed data.
 *
 * Pure, dependency-light: no KV, no SvelteKit, no atproto client. Inject `fetch` and a `CacheAdapter`
 * via the context/options. See ../../../blento-schema-design.md § Source.
 */
export type {
	Source,
	SourceContext,
	CacheAdapter,
	ResolveOptions,
	ResolveResult
} from './types.js';
export { resolve, resolveGraph, resolveNodes, type ResolvedNode } from './resolve.js';
export { cacheKey, MemoryCacheAdapter } from './cache.js';
export { DEFAULT_APPVIEW } from './atproto.js';
