/**
 * `@blento/sources`: a stored `page.atmo` source declaration in, validated data out.
 * Runs wherever `fetch` does (Node, Cloudflare Workers, the browser).
 */
export { resolveSource, resolveInputs, isMethod, isRecord } from './resolve.ts';
export { resolveGenerated, resolveNode, atPath } from './bindings.ts';
export type { NodeData } from './bindings.ts';
export { memoryCache } from './cache.ts';
export { cacheKey as requestCacheKey } from './net.ts';
export {
	methods,
	collections,
	isKnownMethod,
	isKnownCollection,
	BSKY_APPVIEW,
	TOOLS_ATMO,
	ATMO_RSVP
} from './contracts.ts';
export type { KnownMethod, KnownCollection, Output, Params, RecordValue } from './contracts.ts';
export type {
	AnySource,
	BoundItem,
	Budget,
	CacheEntry,
	DataOf,
	Diagnostic,
	DiagnosticCode,
	GeneratedChildren,
	GeneratedItems,
	Input,
	LatestRecordSource,
	Loaded,
	OwnerDidSource,
	QuerySource,
	RecordEntry,
	RecordList,
	RecordRefSource,
	RepoRecordsSource,
	ResolveContext,
	RouteRecordSource,
	SourceCache,
	SourceOptions,
	SourceResult,
	Unavailable
} from './types.ts';

/**
 * The resolver for the old `app.blento.source` shapes, which `apps/web` uses until it reads
 * `page.atmo`. Unchanged; delete `src/legacy` together with `@blento/schema`.
 */
export {
	resolve,
	resolveGraph,
	resolveNodes,
	cacheKey,
	MemoryCacheAdapter,
	DEFAULT_APPVIEW
} from './legacy/index.js';
export type {
	Source,
	SourceContext,
	CacheAdapter,
	ResolveOptions,
	ResolveResult,
	ResolvedNode
} from './legacy/index.js';
