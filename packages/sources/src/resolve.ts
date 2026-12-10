/** `resolveSource` and `resolveInputs`: a stored declaration in, checked data out. */
import * as v from '@atcute/lexicons/validations';
import { isDid, isNsid, isRecordKey } from '@atcute/lexicons/syntax';
import { ComAtprotoRepoGetRecord, ComAtprotoRepoListRecords } from '@atcute/atproto';
import { lexicons } from '@atmo-dev/kit/page';
import { collections, isKnownCollection, isKnownMethod, methods } from './contracts.ts';
import type { KnownCollection, KnownMethod, Output, RecordValue } from './contracts.ts';
import { allowedOrigin, pdsOrigin, serviceOrigin, withDid } from './identity.ts';
import { budget, getJson, now, SourceError } from './net.ts';
import { queryDeps, recordDep, recordFailure } from './record-deps.ts';
import type {
	AnySource,
	DataOf,
	Diagnostic,
	Input,
	Loaded,
	KnownRecord,
	RecordEntry,
	RecordList,
	ResolveContext,
	SourceOptions,
	SourceResult
} from './types.ts';

const { PageAtmoContent, PageAtmoSource } = lexicons;

const NS = 'page.atmo.source#';
const MAX_ATTEMPTS = 3;
const PAGE_BUDGET = 'Stopped';
const RETRYABLE = new Set(['network', 'rateLimited']);

const typeOf = (value: unknown): string | undefined => {
	const type = (value as { $type?: unknown } | null)?.$type;
	return typeof type === 'string' ? type : undefined;
};

export function diagnostic(error: unknown): Diagnostic {
	if (error instanceof SourceError) {
		return {
			code: error.code,
			message: error.message,
			...(error.endpoint ? { endpoint: error.endpoint } : {})
		};
	}
	return { code: 'network', message: error instanceof Error ? error.message : String(error) };
}

/** Checks a stored declaration against its lexicon before anything is done with it. */
function declared<S extends v.BaseSchema>(schema: S, source: unknown): v.InferOutput<S> {
	const result = v.safeParse(schema, source);
	if (!result.ok)
		throw new SourceError('invalid', `Malformed ${typeOf(source)}: ${result.message}`);
	return result.value;
}

/** No answer is kept longer than a day, whatever a page asks for. */
export const MAX_MAX_AGE = 86_400;

/** Seconds an answer stays fresh: what was asked, within `[ctx.minMaxAge, MAX_MAX_AGE]`. */
const maxAgeOf = (ctx: ResolveContext, options: SourceOptions) => {
	const asked = options.maxAge ?? ctx.defaultMaxAge ?? 300;
	const floor = Math.max(0, ctx.minMaxAge ?? 0);
	return Math.min(MAX_MAX_AGE, Math.max(floor, Number.isFinite(asked) ? asked : 0));
};

function xrpc(origin: string, method: string, params: Record<string, unknown>): string {
	const search = new URLSearchParams();
	for (const key of Object.keys(params).sort()) {
		const value = params[key];
		for (const entry of Array.isArray(value) ? value : [value]) {
			if (entry !== undefined) search.append(key, String(entry));
		}
	}
	const query = search.toString();
	return `${origin}/xrpc/${method}${query ? `?${query}` : ''}`;
}

/** Runs `read` and stamps the origin on whatever it throws. */
async function at<T>(origin: string, read: () => Promise<T>): Promise<T> {
	try {
		return await read();
	} catch (error) {
		const { code, message } = diagnostic(error);
		throw new SourceError(code, message, origin);
	}
}

// --- records -----------------------------------------------------------------------------------

function entry(
	repo: string,
	collection: string,
	raw: { uri: string; cid?: string; value: unknown }
) {
	const rkey = raw.uri.split('/')[4] ?? '';
	const known = isKnownCollection(collection);
	const record: RecordEntry = {
		// The URI is rebuilt from what was asked: a PDS may answer with a handle in it.
		uri: `at://${repo}/${collection}/${rkey}`,
		...(raw.cid ? { cid: raw.cid } : {}),
		repo,
		collection,
		rkey,
		value: raw.value,
		validation: !known ? 'unknown' : v.is(collections[collection], raw.value) ? 'valid' : 'invalid'
	};
	return record;
}

const rkeyOf = (record: KnownRecord) => record.uri.split('/')[4] ?? '';

/** The caller's complete listing of a collection, if it handed one in. */
function knownList(ctx: ResolveContext, repo: string, collection: string) {
	return ctx.known?.collections?.find(
		(entry) => entry.repo === repo && entry.collection === collection
	)?.records;
}

/** A result from records the caller handed in: no request, no origin. */
function known<T>(ctx: ResolveContext, data: T, type: string, validated: boolean): Loaded<T> {
	return {
		status: 'ok',
		data,
		type,
		validated,
		endpoint: '',
		fetchedAt: now(ctx).toISOString(),
		cached: true,
		diagnostics: []
	};
}

const listValidated = (collection: string, records: RecordEntry[]) =>
	isKnownCollection(collection) && records.every((record) => record.validation === 'valid');

function repoOf(ctx: ResolveContext, repo: string | undefined): string {
	const did = repo ?? ctx.ownerDid;
	if (!isDid(did)) throw new SourceError('invalid', `Not a DID: ${did}`);
	return did;
}

async function getRecord(
	ctx: ResolveContext,
	repo: string,
	collection: string,
	rkey: string,
	maxAge: number
): Promise<Loaded<RecordEntry>> {
	const dep = { kind: 'records', did: repo, collection, rkey } as const;
	try {
		const result = await readRecord(ctx, repo, collection, rkey, maxAge);
		recordDep(ctx, dep, 'ok');
		return result;
	} catch (error) {
		recordFailure(ctx, dep, error);
		throw error;
	}
}

async function readRecord(
	ctx: ResolveContext,
	repo: string,
	collection: string,
	rkey: string,
	maxAge: number
): Promise<Loaded<RecordEntry>> {
	const uri = `at://${repo}/${collection}/${rkey}`;
	const held =
		ctx.known?.records?.find((record) => record.uri === uri) ??
		knownList(ctx, repo, collection)?.find((record) => rkeyOf(record) === rkey);
	if (held) {
		const record = entry(repo, collection, held);
		return known(ctx, record, collection, record.validation === 'valid');
	}
	if (knownList(ctx, repo, collection)) {
		// The caller handed in the whole collection: a record that is not in it does not exist.
		throw new SourceError('notFound', `No record ${uri}`);
	}
	const origin = await pdsOrigin(ctx, repo);
	const url = xrpc(origin, 'com.atproto.repo.getRecord', { repo, collection, rkey });
	const { value, fetchedAt, cached } = await at(origin, () =>
		getJson(ctx, url, maxAge, (json) => {
			const result = v.safeParse(ComAtprotoRepoGetRecord.mainSchema.output.schema, json);
			if (!result.ok) throw new SourceError('invalidResponse', 'Not a getRecord answer');
			return result.value;
		})
	);
	const record = entry(repo, collection, value);
	return {
		status: 'ok',
		data: record,
		type: collection,
		validated: record.validation === 'valid',
		endpoint: origin,
		fetchedAt,
		cached,
		diagnostics: []
	};
}

/**
 * Reads up to `limit` records of a collection, following cursors. `where` drops records before
 * they count. Stops at the page budget or on a failure and keeps what it has (`partial`).
 */
export async function listRecords(
	ctx: ResolveContext,
	source: { repo?: string; collection: string; limit?: number; order?: string },
	options: SourceOptions & { where?: (record: RecordEntry) => boolean } = {}
): Promise<Loaded<RecordList>> {
	const repo = repoOf(ctx, source.repo);
	const dep = { kind: 'records', did: repo, collection: source.collection } as const;
	try {
		const result = await readList(ctx, repo, source, options);
		// A list cut at its page budget is cut the same way next time; a page that failed is not.
		const failed = result.diagnostics.filter((entry) => !entry.message.startsWith(PAGE_BUDGET));
		recordFailure(ctx, dep, failed.length ? failed : undefined);
		return result;
	} catch (error) {
		recordFailure(ctx, dep, error);
		throw error;
	}
}

async function readList(
	ctx: ResolveContext,
	repo: string,
	source: { repo?: string; collection: string; limit?: number; order?: string },
	options: SourceOptions & { where?: (record: RecordEntry) => boolean }
): Promise<Loaded<RecordList>> {
	const wanted = source.limit ?? 50;
	const held = options.cursor ? undefined : knownList(ctx, repo, source.collection);
	if (held) {
		const sorted = held
			.map((raw) => entry(repo, source.collection, raw))
			.sort((a, b) => (a.rkey < b.rkey ? 1 : a.rkey > b.rkey ? -1 : 0));
		if (source.order === 'rkeyAsc') sorted.reverse();
		const records = sorted
			.filter((record) => !options.where || options.where(record))
			.slice(0, wanted);
		return known(ctx, { records }, source.collection, listValidated(source.collection, records));
	}
	const origin = await pdsOrigin(ctx, repo);
	const maxAge = maxAgeOf(ctx, options);
	const records: RecordEntry[] = [];
	const diagnostics: Diagnostic[] = [];
	const seen = new Set<string>();
	let cursor = options.cursor;
	let fetchedAt = '';
	let cached = true;
	let more = true;
	const limits = budget(ctx);
	const pageSize = Math.min(100, Math.max(1, limits.pageSize));

	for (let page = 0; more && records.length < wanted; page++) {
		if (page >= limits.maxPages) {
			diagnostics.push({
				code: 'budgetExceeded',
				message: `${PAGE_BUDGET} after ${page} pages with ${records.length} of ${wanted} records`,
				endpoint: origin
			});
			break;
		}
		const url = xrpc(origin, 'com.atproto.repo.listRecords', {
			repo,
			collection: source.collection,
			limit: options.where ? pageSize : Math.min(pageSize, wanted - records.length),
			// listRecords returns the highest record key first unless reversed.
			reverse: source.order === 'rkeyAsc' ? true : undefined,
			cursor
		});
		try {
			const result = await at(origin, () =>
				getJson(ctx, url, maxAge, (json) => {
					const parsed = v.safeParse(ComAtprotoRepoListRecords.mainSchema.output.schema, json);
					if (!parsed.ok) throw new SourceError('invalidResponse', 'Not a listRecords answer');
					return parsed.value;
				})
			);
			if (!fetchedAt || result.fetchedAt < fetchedAt) fetchedAt = result.fetchedAt;
			cached &&= result.cached;
			const batch = result.value.records.map((raw) => entry(repo, source.collection, raw));
			let taken = 0;
			for (const record of batch) {
				if (records.length >= wanted) break;
				taken++;
				if (!options.where || options.where(record)) records.push(record);
			}
			const next = result.value.cursor;
			more = !!next && batch.length > 0 && !seen.has(next);
			if (next) seen.add(next);
			// A page cut short by `where` cannot be continued from the service's cursor.
			cursor = more && taken === batch.length ? next : undefined;
		} catch (error) {
			if (page === 0) throw error;
			diagnostics.push(diagnostic(error));
			break;
		}
	}
	return {
		status: diagnostics.length ? 'partial' : 'ok',
		data: { records },
		type: source.collection,
		validated: listValidated(source.collection, records),
		endpoint: origin,
		fetchedAt: fetchedAt || now(ctx).toISOString(),
		cached,
		...(cursor ? { cursor } : {}),
		diagnostics
	};
}

async function routeRecord(ctx: ResolveContext, source: unknown, maxAge: number) {
	const route = declared(PageAtmoSource.routeRecordSchema, source);
	const name = route.param ?? 'rkey';
	const rkey = ctx.routeParams?.[name];
	if (!rkey || !isRecordKey(rkey)) {
		throw new SourceError('notFound', `The route has no record key in "${name}"`);
	}
	const result = await getRecord(ctx, repoOf(ctx, route.repo), route.collection, rkey, maxAge);
	const filter = route.filter as { $type?: string; publication?: string } | undefined;
	if (filter) {
		const passes =
			filter.$type === `${NS}documentFilter` &&
			(result.data.value as { site?: unknown } | null)?.site === filter.publication;
		if (!passes) throw new SourceError('notFound', 'The record does not pass the filter');
	}
	return result;
}

async function latestRecord(ctx: ResolveContext, source: unknown, maxAge: number) {
	const latest = declared(PageAtmoSource.latestRecordSchema, source);
	const list = await listRecords(ctx, { ...latest, limit: 1 }, { maxAge });
	const record = list.data.records[0];
	if (!record) throw new SourceError('notFound', `No ${latest.collection} record`, list.endpoint);
	const { cursor: _cursor, ...rest } = list;
	return { ...rest, data: record, validated: record.validation === 'valid' };
}

async function recordRef(ctx: ResolveContext, source: unknown, maxAge: number) {
	const ref = declared(PageAtmoContent.recordRefSchema, source);
	if ((ref.uri === undefined) === (ref.context === undefined)) {
		throw new SourceError('invalid', 'A recordRef needs exactly one of uri and context');
	}
	if (ref.context) {
		const type = typeOf(ref.context);
		if (type === `${NS}routeRecord`) return routeRecord(ctx, ref.context, maxAge);
		if (type === `${NS}latestRecord`) return latestRecord(ctx, ref.context, maxAge);
		throw new SourceError('unsupported', `Unknown recordRef context: ${type}`);
	}
	const [named, collection, rkey] = ref.uri!.slice(5).split('/');
	if (!named || !isNsid(collection) || !isRecordKey(rkey)) {
		throw new SourceError('invalid', `Not a record URI: ${ref.uri}`);
	}
	// A handle is resolved to the repository's DID first (convert on read keeps handles).
	const repo = isDid(named) ? named : (await withDid(ctx, `at://${named}`)).slice(5);
	return getRecord(ctx, repo, collection, rkey, maxAge);
}

// --- queries -----------------------------------------------------------------------------------

type Scalar = string | number | boolean;
const isScalar = (value: unknown): value is Scalar =>
	typeof value === 'string' || typeof value === 'boolean' || Number.isSafeInteger(value);

/** Literal values pass; `{ $type: 'page.atmo.source#…' }` is replaced as a whole. */
async function parameters(ctx: ResolveContext, raw: unknown, maxAge: number) {
	if (raw === undefined) return {};
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		throw new SourceError('invalid', 'Query params must be an object');
	}
	const value = async (name: string, item: unknown): Promise<Scalar> => {
		// An AT URI that names its repository by handle: the DID instead, so caches and services
		// see one form.
		if (typeof item === 'string' && /^at:\/\/(?!did:)/.test(item)) return withDid(ctx, item);
		if (isScalar(item)) return item;
		switch (typeOf(item)) {
			case `${NS}ownerDid`:
				return ctx.ownerDid;
			case `${NS}routeRecord`:
				return (await routeRecord(ctx, item, maxAge)).data.uri;
			case `${NS}latestRecord`:
				return (await latestRecord(ctx, item, maxAge)).data.uri;
		}
		throw new SourceError('invalid', `Parameter "${name}" is not a literal or a known context`);
	};
	const out: Record<string, Scalar | Scalar[]> = {};
	for (const [name, item] of Object.entries(raw)) {
		if (item === undefined || item === null) continue;
		out[name] = Array.isArray(item)
			? await Promise.all(item.map((element) => value(name, element)))
			: await value(name, item);
	}
	return out;
}

async function target(ctx: ResolveContext, value: unknown): Promise<string> {
	switch (typeOf(value)) {
		case `${NS}endpoint`:
			return allowedOrigin(ctx, declared(PageAtmoSource.endpointSchema, value).uri, true);
		case `${NS}didService`: {
			const service = declared(PageAtmoSource.didServiceSchema, value);
			return serviceOrigin(ctx, service.did, service.id, true);
		}
		case `${NS}pds`:
			return pdsOrigin(ctx, repoOf(ctx, declared(PageAtmoSource.pdsSchema, value).repo));
	}
	throw new SourceError('unsupported', `Unknown query target: ${typeOf(value)}`);
}

async function query(ctx: ResolveContext, source: unknown, options: SourceOptions) {
	const {
		method,
		params: rawParams,
		target: rawTarget
	} = declared(PageAtmoSource.querySchema, source);
	const maxAge = maxAgeOf(ctx, options);
	const params = await parameters(ctx, rawParams, maxAge);
	if (options.cursor) params.cursor = options.cursor;
	const contract = isKnownMethod(method) ? methods[method] : undefined;
	if (contract) {
		const checked = v.safeParse(contract.params, params);
		if (!checked.ok) {
			throw new SourceError('invalid', `Parameters do not match ${method}: ${checked.message}`);
		}
	}

	const primary = await target(ctx, rawTarget);
	const fallbacks = (ctx.fallbackOrigins?.[primary] ?? []).map((origin) =>
		allowedOrigin(ctx, origin, false)
	);
	let origins = [primary, ...fallbacks].slice(0, MAX_ATTEMPTS);
	if (options.cursor) {
		// A cursor belongs to the service that issued it.
		const issuer = (options.endpoint ?? primary).replace(/\/$/, '');
		if (!origins.includes(issuer)) {
			throw new SourceError('denied', `The cursor's endpoint is not allowed: ${issuer}`);
		}
		origins = [issuer];
	}

	const failed: Diagnostic[] = [];
	const done = (origin: string, data: unknown, problems?: unknown) =>
		queryDeps(ctx, { origin, method, params, data }, problems);
	for (const origin of origins) {
		try {
			const { value, fetchedAt, cached } = await at(origin, () =>
				getJson(ctx, xrpc(origin, method, params), maxAge, (json) => {
					if (!contract) return json;
					const result = v.safeParse(contract.output.schema, json);
					if (result.ok) return result.value as unknown;
					throw new SourceError(
						'invalidResponse',
						`The answer does not match ${method}: ${result.message}`
					);
				})
			);
			const cursor = (value as { cursor?: unknown } | null)?.cursor;
			const loaded: Loaded<unknown> = {
				status: 'ok',
				data: value,
				type: method,
				validated: !!contract,
				endpoint: origin,
				fetchedAt,
				cached,
				...(typeof cursor === 'string' && cursor ? { cursor } : {}),
				diagnostics: failed
			};
			done(origin, value);
			return loaded;
		} catch (error) {
			const problem = diagnostic(error);
			failed.push(problem);
			if (!RETRYABLE.has(problem.code)) break;
		}
	}
	done(primary, undefined, failed);
	throw failed;
}

// --- public ------------------------------------------------------------------------------------

/**
 * Resolves one stored source. Never throws: a source that cannot be read is
 * `{ status: 'unavailable', diagnostics }`.
 *
 * Accepts `page.atmo.source#repoRecords`, `#query`, `#routeRecord`, `#latestRecord`, `#ownerDid`
 * and `page.atmo.content#recordRef`. A source read from a record is `unknown` to TypeScript: use
 * `isMethod` / `isRecord` on the result before treating it as a known shape.
 */
export function resolveSource<const S extends AnySource>(
	source: S,
	ctx: ResolveContext,
	options?: SourceOptions
): Promise<SourceResult<DataOf<S>>>;
export function resolveSource(
	source: unknown,
	ctx: ResolveContext,
	options?: SourceOptions
): Promise<SourceResult>;
export async function resolveSource(
	source: unknown,
	ctx: ResolveContext,
	options: SourceOptions = {}
): Promise<SourceResult> {
	try {
		if (ctx.signal?.aborted) throw new SourceError('aborted', 'The request was aborted');
		if (!isDid(ctx.ownerDid)) throw new SourceError('invalid', `Not a DID: ${ctx.ownerDid}`);
		const maxAge = maxAgeOf(ctx, options);
		switch (typeOf(source)) {
			case `${NS}repoRecords`:
				return await listRecords(ctx, declared(PageAtmoSource.repoRecordsSchema, source), options);
			case `${NS}query`:
				return await query(ctx, source, options);
			case `${NS}routeRecord`:
				return await routeRecord(ctx, source, maxAge);
			case `${NS}latestRecord`:
				return await latestRecord(ctx, source, maxAge);
			case 'page.atmo.content#recordRef':
				return await recordRef(ctx, source, maxAge);
			case `${NS}ownerDid`:
				return {
					status: 'ok',
					data: ctx.ownerDid,
					type: 'did',
					validated: true,
					endpoint: '',
					fetchedAt: now(ctx).toISOString(),
					cached: false,
					diagnostics: []
				};
		}
		throw new SourceError('unsupported', `Unknown source type: ${typeOf(source)}`);
	} catch (error) {
		return {
			status: 'unavailable',
			diagnostics: Array.isArray(error) ? (error as Diagnostic[]) : [diagnostic(error)]
		};
	}
}

/**
 * Resolves a node's named inputs. Each input succeeds or fails on its own; `freshness.maxAge` is
 * honoured. Inputs with the same request share it.
 */
export async function resolveInputs(
	inputs: readonly Input[] | undefined,
	ctx: ResolveContext
): Promise<Record<string, SourceResult>> {
	const list = inputs ?? [];
	const results = await Promise.all(
		list.map((input) =>
			resolveSource(input.source as unknown, ctx, { maxAge: input.freshness?.maxAge })
		)
	);
	const out: Record<string, SourceResult> = {};
	// The first of two inputs with one name wins, as a reader would find it.
	list.forEach((input, index) => (out[input.name] ??= results[index]));
	return out;
}

/** Narrows a result to the output of a known method, once it is loaded and validated. */
export function isMethod<M extends KnownMethod>(
	result: SourceResult | undefined,
	method: M
): result is Loaded<Output<M>> {
	return !!result && result.status !== 'unavailable' && result.type === method && result.validated;
}

/** Narrows a record to a known collection, once its value passed that collection's validator. */
export function isRecord<C extends KnownCollection>(
	record: RecordEntry | undefined,
	collection: C
): record is RecordEntry & { value: RecordValue<C> } {
	return !!record && record.collection === collection && record.validation === 'valid';
}
