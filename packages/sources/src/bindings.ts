/**
 * `generatedChildren`: one list-like input turned into items, as the `page.atmo.binding` lexicon
 * says. Rendering, links and display filtering stay with the application.
 */
import * as v from '@atcute/lexicons/validations';
import { lexicons } from '@atmo-dev/kit/page';
import { diagnostic, listRecords, resolveInputs, resolveSource } from './resolve.ts';
import { budget, now } from './net.ts';
import { recordDep } from './record-deps.ts';
import type {
	BoundItem,
	Diagnostic,
	GeneratedChildren,
	GeneratedItems,
	Input,
	RecordEntry,
	ResolveContext,
	SourceResult
} from './types.ts';

const { PageAtmoBinding, PageAtmoSource } = lexicons;

const BINDING = 'page.atmo.binding#';
const DOCUMENT = 'site.standard.document';
const EVENT = 'community.lexicon.calendar.event';
const RSVP = 'community.lexicon.calendar.rsvp';

const typeOf = (value: unknown) => (value as { $type?: unknown } | null)?.$type;
const field = (value: unknown, name: string): unknown =>
	value && typeof value === 'object' ? (value as Record<string, unknown>)[name] : undefined;
const time = (value: unknown) => (typeof value === 'string' ? Date.parse(value) : NaN);

const failed = (diagnostics: Diagnostic[]): GeneratedItems => ({
	status: 'unavailable',
	items: [],
	validated: false,
	diagnostics
});
const none = (code: Diagnostic['code'], message: string) => failed([{ code, message }]);

/** The element at a dotted path such as `feed` or `thread.replies`. Own properties only. */
export function atPath(value: unknown, path: string): unknown {
	let node = value;
	for (const key of path.split('.')) {
		if (!node || typeof node !== 'object' || !Object.hasOwn(node, key)) return undefined;
		node = (node as Record<string, unknown>)[key];
	}
	return node;
}

/** An event that is not over: it ends in the future, or has no end and starts in the future. */
function upcoming(event: unknown, at: number): boolean {
	const ends = time(field(event, 'endsAt'));
	return Number.isNaN(ends) ? time(field(event, 'startsAt')) >= at : ends >= at;
}

/**
 * When the next of these events stops being upcoming: its end, or its start when it has no end
 * (the same rule as `upcoming`). Undefined when none is still ahead of `at`.
 */
export function nextEventChange(events: unknown[], at: number): number | undefined {
	let next: number | undefined;
	for (const value of events) {
		const ends = time(field(value, 'endsAt'));
		const t = Number.isNaN(ends) ? time(field(value, 'startsAt')) : ends;
		if (t > at && (next === undefined || t < next)) next = t;
	}
	return next;
}

const bySoonest = (a: unknown, b: unknown) =>
	time(field(a, 'startsAt')) - time(field(b, 'startsAt'));

/** The events a list of RSVPs answers, read from their own repositories. Shared and budgeted. */
async function withSubjects(ctx: ResolveContext, rsvps: RecordEntry[], maxAge?: number) {
	const problems: Diagnostic[] = [];
	const items = await Promise.all(
		rsvps.map(async (record) => {
			const uri = field(field(record.value, 'subject'), 'uri');
			if (typeof uri !== 'string' || uri.split('/')[3] !== EVENT) return undefined;
			const subject = await resolveSource(
				{ $type: 'page.atmo.content#recordRef', uri } as unknown,
				ctx,
				{ maxAge }
			);
			if (subject.status === 'unavailable') {
				// An event that was deleted is simply not upcoming.
				problems.push(...subject.diagnostics.filter((entry) => entry.code !== 'notFound'));
				return undefined;
			}
			return { kind: 'record' as const, record, subject: subject.data as RecordEntry };
		})
	);
	return { items: items.filter((item) => item !== undefined), failed: problems };
}

/**
 * The pages after `first` of a `#query` list, following its cursor until `wanted` items, the
 * page budget, a repeated or missing cursor, or an empty page. Each page is its own cached
 * request. A failed page ends the list with what it has.
 */
async function morePages(
	ctx: ResolveContext,
	source: unknown,
	first: SourceResult,
	path: string,
	wanted: number,
	maxAge: number | undefined
): Promise<{ values: unknown[]; diagnostics: Diagnostic[] }> {
	const values: unknown[] = [];
	const diagnostics: Diagnostic[] = [];
	if (first.status === 'unavailable') return { values, diagnostics };
	let count = (atPath(first.data, path) as unknown[]).length;
	let cursor = first.cursor;
	const endpoint = first.endpoint;
	const seen = new Set<string>();
	const { maxPages } = budget(ctx);
	for (let page = 1; cursor && count < wanted && !seen.has(cursor); page++) {
		if (page >= maxPages) {
			diagnostics.push({
				code: 'budgetExceeded',
				message: `Stopped after ${page} pages with ${count} of ${wanted} items`,
				...(endpoint ? { endpoint } : {})
			});
			break;
		}
		seen.add(cursor);
		const next = await resolveSource(source, ctx, { maxAge, cursor, endpoint });
		if (next.status === 'unavailable') {
			diagnostics.push(...next.diagnostics);
			break;
		}
		const batch = atPath(next.data, path);
		if (!Array.isArray(batch) || batch.length === 0) break;
		values.push(...batch);
		count += batch.length;
		cursor = next.cursor;
	}
	return { values, diagnostics };
}

/**
 * Resolves the items of a node's `generatedChildren`.
 *
 * - `#items` over a `#query`: the array at `path`, in output order.
 * - `#records` over `#repoRecords`: the records, in source order. `view: 'upcoming'`: events not
 *   yet over, soonest first; for RSVPs the event is read too and returned as `subject`. With
 *   `ctx.keepPast`: every event, soonest first, and no `maxItems` cut (the renderer filters by
 *   the time it shows the list, then cuts).
 * - `#documents` over `#repoRecords`: `site.standard.document` records of `publication`, newest
 *   `publishedAt` first. The source's `limit` counts matching documents.
 *
 * `maxItems` (else the source's `limit`, else 50) caps the list.
 */
export async function resolveGenerated(
	node: { inputs?: readonly Input[]; generatedChildren?: GeneratedChildren },
	ctx: ResolveContext,
	/** The node's inputs, when `resolveInputs` already ran. */
	resolved?: Record<string, SourceResult>
): Promise<GeneratedItems> {
	const { source: _source, ...items } = await generate(node, ctx, resolved);
	return items;
}

async function generate(
	node: { inputs?: readonly Input[]; generatedChildren?: GeneratedChildren },
	ctx: ResolveContext,
	resolved?: Record<string, SourceResult>
): Promise<GeneratedItems & { source?: SourceResult }> {
	const generated = node.generatedChildren;
	const input = node.inputs?.find((entry) => entry.name === generated?.input);
	if (!generated || !input) return none('invalid', 'generatedChildren names no input of this node');
	const binding = generated.binding as unknown;
	const source = input.source as unknown;
	const kind = typeOf(binding);
	const sourceKind = typeOf(source);
	const maxAge = input.freshness?.maxAge;
	const limit = field(source, 'limit');
	const max = generated.maxItems ?? (typeof limit === 'number' ? limit : 50);
	const view = field(binding, 'view');
	const hint = typeof view === 'string' ? { view } : {};
	const load = async () => resolved?.[input.name] ?? (await resolveSource(source, ctx, { maxAge }));

	try {
		if (kind === `${BINDING}items`) {
			if (sourceKind !== 'page.atmo.source#query') {
				return none('invalid', '#items needs a #query input');
			}
			const { path } = v.parse(PageAtmoBinding.itemsSchema, binding);
			const result = await load();
			if (result.status === 'unavailable') return failed(result.diagnostics);
			const list = atPath(result.data, path);
			const diagnostics = [...result.diagnostics];
			if (!Array.isArray(list)) {
				diagnostics.push({ code: 'invalidResponse', message: `No array at "${path}"` });
			}
			const values = Array.isArray(list) ? [...list] : [];
			// `maxItems` above the query's own `limit` asks for more pages: its cursor is followed.
			const pageLimit = field(field(source, 'params'), 'limit');
			if (
				Array.isArray(list) &&
				generated.maxItems !== undefined &&
				typeof pageLimit === 'number' &&
				generated.maxItems > pageLimit
			) {
				const more = await morePages(ctx, source, result, path, generated.maxItems, maxAge);
				values.push(...more.values);
				diagnostics.push(...more.diagnostics);
			}
			return {
				status: !Array.isArray(list)
					? 'unavailable'
					: diagnostics.length > result.diagnostics.length
						? 'partial'
						: result.status,
				items: values.slice(0, max).map((value): BoundItem => ({ kind: 'item', value })),
				...hint,
				type: result.type,
				validated: result.validated,
				diagnostics
			};
		}

		if (kind !== `${BINDING}records` && kind !== `${BINDING}documents`) {
			return none('unsupported', `Unknown binding type: ${String(kind)}`);
		}
		if (sourceKind !== 'page.atmo.source#repoRecords') {
			return none('invalid', 'A record binding needs a #repoRecords input');
		}
		const page = field(binding, 'itemPage');
		const item = (record: RecordEntry): BoundItem => ({
			kind: 'record',
			record,
			...(typeof page === 'string' ? { itemPage: { page, rkey: record.rkey } } : {})
		});

		if (kind === `${BINDING}documents`) {
			const { publication } = v.parse(PageAtmoBinding.documentsSchema, binding);
			const declared = v.parse(PageAtmoSource.repoRecordsSchema, source);
			if (declared.collection !== DOCUMENT) {
				return none('invalid', `#documents needs a ${DOCUMENT} input`);
			}
			const result = await listRecords(ctx, declared, {
				maxAge,
				where: (record) => !publication || field(record.value, 'site') === publication
			});
			// By instant, not by string: timestamps may carry different offsets. Undated ones last.
			const published = (record: RecordEntry) => time(field(record.value, 'publishedAt')) || 0;
			const records = [...result.data.records].sort((a, b) => published(b) - published(a));
			return {
				status: result.status,
				items: records.slice(0, max).map(item),
				type: result.type,
				validated: result.validated,
				diagnostics: result.diagnostics,
				source: result
			};
		}

		const result = (await load()) as SourceResult<{ records: RecordEntry[] }>;
		if (result.status === 'unavailable') return failed(result.diagnostics);
		let items = result.data.records.map(item);
		const diagnostics = [...result.diagnostics];
		const keepAll =
			!!ctx.keepPast && view === 'upcoming' && (result.type === EVENT || result.type === RSVP);
		if (view === 'upcoming' && (result.type === EVENT || result.type === RSVP)) {
			const at = now(ctx).getTime();
			if (result.type === RSVP) {
				const subjects = await withSubjects(ctx, result.data.records, maxAge);
				items = subjects.items;
				diagnostics.push(...subjects.failed);
			}
			const event = (entry: BoundItem) =>
				entry.kind === 'record' ? (entry.subject ?? entry.record).value : undefined;
			items = items
				.filter((entry) => ctx.keepPast || upcoming(event(entry), at))
				.sort((a, b) => bySoonest(event(a), event(b)));
			// The list changes when the next event is over (planning/page-cache.md §2). With
			// `keepPast` the renderer filters, but the page is still due then: the stored data
			// then drops nothing, and the next render starts from the new state.
			const next = nextEventChange(items.map(event), at);
			if (next !== undefined) {
				recordDep(ctx, { kind: 'clock', at: new Date(next).toISOString() }, 'ok');
			}
		}
		return {
			status: diagnostics.length ? 'partial' : 'ok',
			// With `keepPast` no cut: which events are the next `max` depends on the time the list
			// is shown, so the renderer cuts after filtering. The source's `limit` still bounds it.
			items: keepAll ? items : items.slice(0, max),
			...hint,
			type: result.type,
			validated: result.validated,
			diagnostics
		};
	} catch (error) {
		if (error instanceof v.ValidationError) return none('invalid', error.message);
		return failed([diagnostic(error)]);
	}
}

export interface NodeData {
	/** Every input by name. */
	inputs: Record<string, SourceResult>;
	/** Present when the node has `generatedChildren`. */
	generated?: GeneratedItems;
	/** Present when the node's content is a `page.atmo.content#recordRef`. */
	record?: SourceResult<RecordEntry>;
}

/** Everything one node needs from the network: its inputs, its generated items, its record. */
export async function resolveNode(
	node: {
		inputs?: readonly Input[];
		generatedChildren?: GeneratedChildren;
		content?: unknown;
	},
	ctx: ResolveContext
): Promise<NodeData> {
	const isRef = typeOf(node.content) === 'page.atmo.content#recordRef';
	// A `#documents` list reads its input itself, filtered; reading it a second time unfiltered
	// would only cost requests. Its input then holds the documents that passed.
	const filtered =
		typeOf(node.generatedChildren?.binding) === `${BINDING}documents`
			? node.generatedChildren?.input
			: undefined;
	const [inputs, record] = await Promise.all([
		resolveInputs(
			node.inputs?.filter((input) => input.name !== filtered),
			ctx
		),
		isRef ? (resolveSource(node.content, ctx) as Promise<SourceResult<RecordEntry>>) : undefined
	]);
	if (!node.generatedChildren) return { inputs, ...(record ? { record } : {}) };
	const { source, ...generated } = await generate(node, ctx, inputs);
	if (filtered !== undefined) {
		inputs[filtered] = source ?? { status: 'unavailable', diagnostics: generated.diagnostics };
	}
	return { inputs, generated, ...(record ? { record } : {}) };
}
