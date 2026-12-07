/**
 * DID documents, cached. Shared by the legacy reads (`getPDS` in `methods.ts`) and the
 * `@blento/sources` context of a render (`sources.server.ts`), so a render resolves each DID once.
 *
 * - In memory per isolate (bounded), with in-flight sharing.
 * - On the server, also in Workers KV (`USER_DATA_CACHE`), under the key and entry format
 *   `@blento/sources` uses for the same request (`sources:1:<document URL>`), for an hour, as
 *   sources' own `DID_MAX_AGE`. Either side's entry serves the other.
 *
 * Failures are not cached.
 */
import { PLC_URL } from './settings';

/** `@blento/sources`' `CacheEntry` (not imported: this module is also in the browser bundle). */
export interface CacheEntry {
	data: unknown;
	fetchedAt: string;
	expiresAt: number;
}

/** `@blento/sources`' cache key of a request (`requestCacheKey`); a test keeps them equal. */
export async function requestCacheKey(url: string): Promise<string> {
	if (url.length <= 240) return `sources:1:${url}`;
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url));
	const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'));
	return `sources:1:sha256:${hex.join('')}`;
}

export const DID_MAX_AGE = 3600;
const MAX_ENTRIES = 2000;
const TIMEOUT_MS = 10_000;

/** The part of a Workers KV namespace used here. */
export interface DidDocumentStore {
	get(key: string, type: 'json'): Promise<unknown>;
	put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

let store: (() => { kv?: DidDocumentStore; waitUntil?: (p: Promise<unknown>) => void }) | undefined;

/** Server only: where entries are shared across isolates. Called once from `hooks.server.ts`. */
export function useDidDocumentStore(get: NonNullable<typeof store>) {
	store = get;
}

const memory = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<CacheEntry>>();

export class DidDocumentError extends Error {
	constructor(
		message: string,
		/** True when the document does not exist (as opposed to a failed request). */
		public notFound = false
	) {
		super(message);
	}
}

/**
 * The URL of a DID document, as `@blento/sources` builds it (so both share cache entries), or
 * undefined for a DID this module does not resolve.
 */
export function documentUrl(did: string): string | undefined {
	if (/^did:plc:[a-z2-7]+$/.test(did)) return `${PLC_URL.replace(/\/$/, '')}/${did}`;
	if (did.startsWith('did:web:')) {
		// As `@atcute/identity` builds it (the resolver this replaces); for a plain host that is the
		// same URL `@blento/sources` asks for.
		try {
			const [host, ...path] = did.slice(8).split(':').map(decodeURIComponent);
			const url = new URL(
				`https://${host}${path.length ? `/${path.join('/')}/did.json` : '/.well-known/did.json'}`
			);
			if (url.hostname === 'localhost') url.protocol = 'http:';
			return url.href;
		} catch {
			return undefined;
		}
	}
	return undefined;
}

const fresh = (entry: CacheEntry | null | undefined, now = Date.now()): entry is CacheEntry =>
	!!entry &&
	entry.expiresAt > now &&
	Date.parse(entry.fetchedAt) + DID_MAX_AGE * 1000 > now &&
	!!entry.data &&
	typeof entry.data === 'object';

function remember(url: string, entry: CacheEntry) {
	memory.delete(url);
	if (memory.size >= MAX_ENTRIES) memory.delete(memory.keys().next().value!);
	memory.set(url, entry);
}

/**
 * A cached entry for `url`, from memory (or a request already under way), else from KV unless
 * `kv` is false; undefined on a miss.
 */
export async function cachedDocument(url: string, kv = true): Promise<CacheEntry | undefined> {
	const hit = memory.get(url);
	if (fresh(hit)) return hit;
	if (hit) memory.delete(url);
	const pending = inflight.get(url);
	if (pending) return pending.catch(() => undefined);
	if (!kv) return undefined;
	return fromKv(url);
}

async function fromKv(url: string): Promise<CacheEntry | undefined> {
	const kv = store?.().kv;
	if (!kv) return undefined;
	try {
		const entry = (await kv.get(await requestCacheKey(url), 'json')) as CacheEntry | null;
		if (fresh(entry)) {
			remember(url, entry);
			return entry;
		}
	} catch {
		// A cache that fails is a cache that misses.
	}
	return undefined;
}

/** Keeps an entry another reader fetched (the sources context), in memory. */
export function rememberDocument(url: string, entry: CacheEntry) {
	if (fresh(entry)) remember(url, entry);
}

async function fetchDocument(did: string, url: string): Promise<CacheEntry> {
	let response: Response;
	try {
		response = await fetch(url, {
			redirect: 'manual',
			signal: AbortSignal.timeout(TIMEOUT_MS),
			headers: { accept: 'application/did+ld+json,application/did+json,application/json' }
		});
	} catch (error) {
		throw new DidDocumentError(`DID document of ${did}: ${String(error)}`);
	}
	if (response.status === 404 || response.status === 410) {
		throw new DidDocumentError(`No DID document for ${did}`, true);
	}
	if (!response.ok) throw new DidDocumentError(`DID document of ${did}: ${response.status}`);
	const data = (await response.json().catch(() => null)) as { id?: unknown } | null;
	if (!data || typeof data !== 'object' || data.id !== did) {
		throw new DidDocumentError(`Invalid DID document for ${did}`);
	}
	const now = Date.now();
	const entry = {
		data,
		fetchedAt: new Date(now).toISOString(),
		expiresAt: now + DID_MAX_AGE * 1000
	};
	remember(url, entry);
	const target = store?.();
	if (target?.kv) {
		const write = requestCacheKey(url).then((key) =>
			target.kv!.put(key, JSON.stringify(entry), { expirationTtl: DID_MAX_AGE })
		);
		if (target.waitUntil) target.waitUntil(write.catch(() => {}));
		else await write.catch(() => {});
	}
	return entry;
}

/** The cache entry of a DID document: memory, KV, else one request shared by all callers. */
export async function documentEntry(did: string): Promise<CacheEntry> {
	const url = documentUrl(did);
	if (!url) throw new DidDocumentError(`Unsupported DID: ${did}`, true);
	const cached = await cachedDocument(url);
	if (cached) return cached;
	let pending = inflight.get(url);
	if (!pending) {
		pending = fetchDocument(did, url);
		inflight.set(url, pending);
		const clear = () => inflight.delete(url);
		pending.then(clear, clear);
	}
	return pending;
}

export interface DidDocument {
	id: string;
	alsoKnownAs?: string[];
	service?: { id: string; type?: string; serviceEndpoint: unknown }[];
}

export const getDidDocument = async (did: string) => (await documentEntry(did)).data as DidDocument;

/** The `#atproto_pds` endpoint of a DID document. */
export function pdsOf(doc: DidDocument): string | undefined {
	for (const service of Array.isArray(doc.service) ? doc.service : []) {
		// As the resolver this replaces did: the exact id, the endpoint as a string.
		if (service?.id === '#atproto_pds') return String(service.serviceEndpoint);
	}
}

/** The handle a DID document claims: its first `at://` alias. */
export function claimedHandle(doc: DidDocument): string | undefined {
	const alias = (doc.alsoKnownAs ?? []).find((value) => value.startsWith('at://'));
	return alias?.slice(5).toLowerCase();
}

/** Tests only. */
export function clearDidDocuments() {
	memory.clear();
	inflight.clear();
}
