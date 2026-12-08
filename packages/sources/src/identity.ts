/**
 * DID document lookups: the PDS of a repository, or another service named by its id; and handles
 * in AT URIs.
 */
import { isDid, isHandle } from '@atcute/lexicons/syntax';
import { getJson, publicOrigin, SourceError } from './net.ts';
import { identityDep, recordDep } from './record-deps.ts';
import { IDENTITY } from './deps.ts';
import type { ResolveContext } from './types.ts';

const DID_MAX_AGE = 3600;
const HANDLE_MAX_AGE = 3600;
const HANDLE_RESOLVER = 'https://public.api.bsky.app';

interface Service {
	id: string;
	endpoint: string;
}

function documentUrl(ctx: ResolveContext, did: string): string {
	if (/^did:plc:[a-z2-7]{24}$/.test(did)) {
		return `${(ctx.plcDirectory ?? 'https://plc.directory').replace(/\/$/, '')}/${did}`;
	}
	if (did.startsWith('did:web:')) {
		// Host only, or host and path segments. Ports (`%3A`) are not supported.
		const [host, ...path] = did.slice(8).split(':');
		if (/^[a-z0-9.-]+$/i.test(host) && path.every((part) => /^[A-Za-z0-9._-]+$/.test(part))) {
			const origin = allowedOrigin(ctx, `https://${host}`, !!ctx.restrictPds);
			return path.length
				? `${origin}/${path.join('/')}/did.json`
				: `${origin}/.well-known/did.json`;
		}
	}
	throw new SourceError('invalid', `Unsupported DID: ${did}`);
}

function services(did: string, json: unknown): Service[] {
	const list = (json as { service?: unknown } | null)?.service;
	if (!Array.isArray(list)) throw new SourceError('invalidResponse', `No services for ${did}`);
	return list.flatMap((entry) => {
		const { id, serviceEndpoint } = (entry ?? {}) as { id?: unknown; serviceEndpoint?: unknown };
		if (typeof id !== 'string' || typeof serviceEndpoint !== 'string') return [];
		return [{ id: id.startsWith('#') ? id : id.slice(id.indexOf('#')), endpoint: serviceEndpoint }];
	});
}

/**
 * The origin of the service `id` (for example `#atproto_pds`) in the DID document of `did`.
 * `restricted`: the origin has to be in `allowedOrigins`, when there is such a list.
 */
export async function serviceOrigin(
	ctx: ResolveContext,
	did: string,
	id: string,
	restricted: boolean
): Promise<string> {
	let value: Service[];
	try {
		const url = documentUrl(ctx, did);
		({ value } = await getJson(ctx, url, DID_MAX_AGE, (json) => services(did, json)));
		identityDep(ctx, did);
	} catch (error) {
		identityDep(ctx, did, error);
		throw error;
	}
	const wanted = id.startsWith('#') ? id : `#${id}`;
	const service = value.find((entry) => entry.id === wanted);
	if (!service) throw new SourceError('notFound', `${did} has no service ${wanted}`);
	return allowedOrigin(ctx, service.endpoint, restricted);
}

/** The PDS of a repository. Any public host, unless the app sets `restrictPds`. */
export const pdsOrigin = (ctx: ResolveContext, did: string) =>
	serviceOrigin(ctx, did, '#atproto_pds', !!ctx.restrictPds);

/**
 * Checks a destination. An origin the caller lists in `allowedOrigins` is taken as is (this is how
 * a local test server is reached); anything else has to be a public HTTPS origin, and when
 * `restricted` and a list exists, has to be on it.
 */
export function allowedOrigin(ctx: ResolveContext, uri: string, restricted: boolean): string {
	const listed = ctx.allowedOrigins?.map((origin) => origin.replace(/\/$/, ''));
	if (listed?.includes(uri.replace(/\/$/, ''))) return uri.replace(/\/$/, '');
	const origin = publicOrigin(uri);
	if (restricted && listed) throw new SourceError('denied', `Origin is not allowed: ${origin}`);
	return origin;
}

/**
 * The DID of a repository named by DID or handle. A handle is resolved with
 * `com.atproto.identity.resolveHandle` at `ctx.handleResolver`; anything else is `invalid`.
 */
export async function repoDid(ctx: ResolveContext, repo: string): Promise<string> {
	if (isDid(repo)) return repo;
	if (!isHandle(repo)) throw new SourceError('invalid', `Not a DID or handle: ${repo}`);
	const origin = (ctx.handleResolver ?? HANDLE_RESOLVER).replace(/\/$/, '');
	const url = `${origin}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(repo.toLowerCase())}`;
	try {
		const { value } = await getJson(ctx, url, HANDLE_MAX_AGE, (json) => {
			const did = (json as { did?: unknown } | null)?.did;
			if (typeof did !== 'string' || !isDid(did)) {
				throw new SourceError('invalidResponse', `No DID for ${repo}`);
			}
			return did;
		});
		recordDep(ctx, { kind: 'records', did: value, collection: IDENTITY }, 'ok');
		return value;
	} catch (error) {
		recordDep(
			ctx,
			{ kind: 'external', origin, method: 'com.atproto.identity.resolveHandle' },
			error instanceof SourceError && (error.code === 'rejected' || error.code === 'notFound')
				? 'ok'
				: 'unavailable'
		);
		if (error instanceof SourceError) {
			// A handle that does not resolve names no repository.
			const code = error.code === 'rejected' ? 'notFound' : error.code;
			throw new SourceError(code, `Handle ${repo}: ${error.message}`, origin);
		}
		throw error;
	}
}

/** `at://<handle>/…` with the handle replaced by its DID; other values unchanged. */
export async function withDid(ctx: ResolveContext, uri: string): Promise<string> {
	const match = /^at:\/\/([^/?#]+)(.*)$/.exec(uri);
	if (!match || isDid(match[1])) return uri;
	return `at://${await repoDid(ctx, match[1])}${match[2]}`;
}
