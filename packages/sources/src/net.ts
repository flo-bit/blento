/**
 * The only place that touches the network: bounded, unauthenticated JSON GETs, shared per
 * context and cached. Uses `fetch`, `URL`, `AbortSignal` and streams only.
 */
import { memoryCache } from './cache.ts';
import type { Budget, CacheEntry, DiagnosticCode, ResolveContext, SourceCache } from './types.ts';

export class SourceError extends Error {
	constructor(
		public code: DiagnosticCode,
		message: string,
		public endpoint?: string
	) {
		super(message);
	}
}

export interface Fetched {
	json: unknown;
	fetchedAt: string;
	cached: boolean;
}

interface State {
	cache: SourceCache;
	inflight: Map<string, Promise<Fetched>>;
	requests: number;
}

const states = new WeakMap<ResolveContext, State>();
const state = (ctx: ResolveContext): State => {
	let found = states.get(ctx);
	if (!found) {
		found = { cache: ctx.cache ?? memoryCache(), inflight: new Map(), requests: 0 };
		states.set(ctx, found);
	}
	return found;
};

export const budget = (ctx: ResolveContext): Budget => ({
	requestTimeoutMs: 10_000,
	maxResponseBytes: 2_000_000,
	maxPages: 10,
	pageSize: 100,
	maxRequests: 100,
	...ctx.budget
});

export const now = (ctx: ResolveContext): Date => ctx.now?.() ?? new Date();

const PRIVATE_SUFFIXES = ['localhost', 'local', 'internal', 'home.arpa', 'lan', 'test'];
/** Public DNS zones whose names resolve to an address written in the name, or to loopback. */
const IP_IN_NAME_SUFFIXES = [
	'nip.io',
	'sslip.io',
	'xip.io',
	'localtest.me',
	'lvh.me',
	'vcap.me',
	'traefik.me',
	'local.gd',
	'lacolhost.com'
];
const under = (host: string, suffixes: string[]) =>
	suffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
/** `10.0.0.1.example.com`, `10-0-0-1.example.com`, `ip-10-0-0-1.example.com`. */
const EMBEDDED_IP = /(^|[.-])\d{1,3}([.-])\d{1,3}\2\d{1,3}\2\d{1,3}($|[.-])/;

/**
 * Returns the origin when `uri` is a bare public HTTPS origin on the default port, else throws
 * `denied`. Names that carry an IP address are refused too. This checks the URL, not DNS: a
 * server that can reach private networks needs `allowedOrigins` or its own egress rules.
 */
export function publicOrigin(uri: string): string {
	let url: URL;
	try {
		url = new URL(uri);
	} catch {
		throw new SourceError('denied', `Not a URL: ${uri}`);
	}
	const host = url.hostname.toLowerCase();
	const bare =
		url.pathname === '/' &&
		!url.search &&
		!url.hash &&
		!url.username &&
		!url.password &&
		url.port === '';
	const named =
		host.includes('.') &&
		!host.endsWith('.') &&
		!host.startsWith('[') &&
		!/^[\d.]+$/.test(host) &&
		!EMBEDDED_IP.test(host) &&
		!under(host, PRIVATE_SUFFIXES) &&
		!under(host, IP_IN_NAME_SUFFIXES);
	if (url.protocol !== 'https:' || !bare || !named) {
		throw new SourceError('denied', `Not a public HTTPS origin: ${uri}`);
	}
	return url.origin;
}

async function readBody(response: Response, limit: number): Promise<string> {
	if (!response.body) return response.text();
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let size = 0;
	let text = '';
	for (;;) {
		const { value, done } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > limit) {
			await reader.cancel().catch(() => {});
			throw new SourceError('invalidResponse', `Response is larger than ${limit} bytes`);
		}
		text += decoder.decode(value, { stream: true });
	}
	return text + decoder.decode();
}

async function request(ctx: ResolveContext, url: string): Promise<unknown> {
	const limits = budget(ctx);
	const shared = state(ctx);
	if (shared.requests >= limits.maxRequests) {
		throw new SourceError('budgetExceeded', `Request budget of ${limits.maxRequests} is used up`);
	}
	shared.requests++;
	const timeout = AbortSignal.timeout(limits.requestTimeoutMs);
	let response: Response;
	let body: string;
	try {
		// `manual`: a redirect could lead anywhere, so it counts as a failure. No credentials are
		// ever sent: there are none, and the requests are cross-origin.
		response = await (ctx.fetch ?? fetch)(url, {
			redirect: 'manual',
			signal: ctx.signal ? AbortSignal.any([ctx.signal, timeout]) : timeout,
			headers: { accept: 'application/json' }
		});
		body = await readBody(response, limits.maxResponseBytes);
	} catch (error) {
		if (error instanceof SourceError) throw error;
		if (ctx.signal?.aborted) throw new SourceError('aborted', 'The request was aborted');
		throw new SourceError(
			'network',
			timeout.aborted ? 'The request timed out' : `The request failed: ${String(error)}`
		);
	}
	let json: unknown;
	try {
		json = JSON.parse(body);
	} catch {
		json = undefined;
	}
	if (!response.ok) {
		const { error, message } = (json ?? {}) as { error?: unknown; message?: unknown };
		const detail = [response.status || 'redirect', error, message]
			.filter((part) => typeof part === 'string' || typeof part === 'number')
			.join(' ');
		const name = typeof error === 'string' ? error : '';
		throw new SourceError(
			response.status === 429
				? 'rateLimited'
				: response.status === 404 || /NotFound$/.test(name)
					? 'notFound'
					: response.status >= 400 && response.status < 500
						? 'rejected'
						: 'network',
			`Request failed (${detail})`
		);
	}
	if (json === undefined) throw new SourceError('invalidResponse', 'Response is not JSON');
	return json;
}

/**
 * The cache key of a request: its URL, or a SHA-256 of it when the URL is long (key-value stores
 * limit key length; Workers KV allows 512 bytes).
 */
export async function cacheKey(url: string): Promise<string> {
	if (url.length <= 240) return `sources:1:${url}`;
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url));
	const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'));
	return `sources:1:sha256:${hex.join('')}`;
}

// A cache that fails is a cache that misses.
async function read(cache: SourceCache, key: string) {
	try {
		return await cache.get(key);
	} catch {
		return undefined;
	}
}
async function write(cache: SourceCache, key: string, entry: CacheEntry, ttl: number) {
	try {
		await cache.set(key, entry, ttl);
	} catch {
		// ignored
	}
}

/**
 * GET `url` as JSON. Identical URLs asked through one context share one request; answers stay in
 * the cache for `maxAge` seconds. `accept` runs before an answer is cached and again on a hit, so
 * the cache never keeps or serves a rejected body.
 */
export async function getJson<T>(
	ctx: ResolveContext,
	url: string,
	maxAge: number,
	accept: (json: unknown) => T
): Promise<Fetched & { value: T }> {
	const shared = state(ctx);
	let pending = shared.inflight.get(url);
	if (!pending) {
		pending = (async (): Promise<Fetched> => {
			const time = now(ctx);
			const key = maxAge > 0 ? await cacheKey(url) : '';
			if (maxAge > 0) {
				const hit = await read(shared.cache, key);
				// Fresh by the writer's lifetime and by this reader's: an entry another page stored
				// with a longer maxAge does not outlive what this one asked for.
				const fresh =
					!!hit &&
					hit.expiresAt > time.getTime() &&
					Date.parse(hit.fetchedAt) + maxAge * 1000 > time.getTime();
				if (hit && fresh) {
					try {
						accept(hit.data);
						return { json: hit.data, fetchedAt: hit.fetchedAt, cached: true };
					} catch {
						// A cached body that no longer passes is read again.
					}
				}
			}
			const json = await request(ctx, url);
			accept(json);
			const fetchedAt = time.toISOString();
			if (maxAge > 0) {
				const entry = { data: json, fetchedAt, expiresAt: time.getTime() + maxAge * 1000 };
				await write(shared.cache, key, entry, maxAge);
			}
			return { json, fetchedAt, cached: false };
		})();
		shared.inflight.set(url, pending);
		const clear = () => shared.inflight.delete(url);
		pending.then(clear, clear);
	}
	const fetched = await pending;
	return { ...fetched, value: accept(fetched.json) };
}
