/**
 * Store renders through Cloudflare Queues (planning/page-cache.md §4, §5): one message per site,
 * consumed one at a time per invocation (`max_batch_size: 1`) with bounded concurrency and
 * retries (wrangler.jsonc). The consumer is the Worker's `queue` handler, which the build appends
 * (`scripts/append-render-queue.mjs`) and which calls `consume` here through the internal
 * renderer: `POST /__atmo/render` with the message.
 */
import type { D1Database } from '@cloudflare/workers-types';
import { ensureRenderTables } from './schema.ts';

export interface RenderMessage {
	did: string;
	reason: 'batch' | 'new' | 'event' | 'timer' | 'save' | 'manual' | 'continue' | 'miss' | 'domain';
	paths?: string[];
	/**
	 * Custom domains to check for this site (the domain path knows them; `CUSTOM_DOMAINS` maps a
	 * domain to its DID only). Each is used only when bound to `did`.
	 */
	customDomains?: string[];
}

const REASONS = new Set([
	'batch',
	'new',
	'event',
	'timer',
	'save',
	'manual',
	'continue',
	// A visitor asked for a page the store did not have (serve.ts).
	'miss',
	// A custom domain was activated or removed.
	'domain'
]);
const DID = /^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]+)$/;
export const isRenderMessage = (value: unknown): value is RenderMessage => {
	const message = value as RenderMessage | null;
	return (
		!!message &&
		typeof message.did === 'string' &&
		DID.test(message.did) &&
		REASONS.has(message.reason) &&
		[message.paths, message.customDomains].every(
			(list) =>
				list === undefined ||
				(Array.isArray(list) &&
					list.length <= 200 &&
					list.every((item) => typeof item === 'string'))
		)
	);
};

/**
 * Every DID with Blento or `page.atmo` records in the index: the batch of §5. The order is
 * stable (by DID), so a second call continues where `after` left off.
 */
export async function siteDids(
	/** The index (`DB`). */
	db: D1Database,
	options: { after?: string; limit?: number } = {}
): Promise<string[]> {
	const tables = ['records_card', 'records_page', 'records_atmoSite'];
	const union = tables.map((table) => `SELECT did FROM ${table}`).join(' UNION ');
	const { results } = await db
		.prepare(`SELECT did FROM (${union}) WHERE did > ? ORDER BY did LIMIT ?`)
		.bind(options.after ?? '', options.limit ?? 10_000)
		.all<{ did: string }>();
	return results.map((row) => row.did);
}

/**
 * D1 refuses a statement with more than 100 bound parameters ("too many SQL variables"). An
 * `IN (…)` list of DIDs is cut to this many, which leaves room for the other parameters; a
 * Queues `sendBatch` (100 messages at most) gets the same chunk.
 */
export const IN_CHUNK = 90;
/** Rows per `render_site` insert in `enqueue`: 3 parameters each. */
const MARK_ROWS = 30;

/**
 * Enqueues `dids` for a store render, skipping those already queued (`queued_at`, cleared by the
 * render) unless the mark is older than `stale` ms. Returns how many were sent.
 */
export async function enqueue(
	/** `RENDER_DB`. */
	db: D1Database,
	queue: { sendBatch(messages: { body: RenderMessage }[]): Promise<unknown> },
	dids: string[],
	reason: RenderMessage['reason'],
	options: { now?: number; stale?: number } = {}
): Promise<number> {
	await ensureRenderTables(db);
	const now = options.now ?? Date.now();
	const stale = options.stale ?? 3600_000;
	let sent = 0;
	for (let i = 0; i < dids.length; i += IN_CHUNK) {
		const chunk = dids.slice(i, i + IN_CHUNK);
		const placeholders = chunk.map(() => '?').join(',');
		const { results } = await db
			.prepare(
				`SELECT did FROM render_site WHERE did IN (${placeholders})
				 AND queued_at IS NOT NULL AND queued_at > ?`
			)
			.bind(...chunk, now - stale)
			.all<{ did: string }>();
		const queued = new Set(results.map((row) => row.did));
		const fresh = chunk.filter((did) => !queued.has(did));
		if (!fresh.length) continue;
		// A Queues batch holds at most 100 messages.
		await queue.sendBatch(fresh.map((did) => ({ body: { did, reason } })));
		// Many rows per statement, 3 parameters each, within D1's 100.
		const statements = [];
		for (let j = 0; j < fresh.length; j += MARK_ROWS) {
			const rows = fresh.slice(j, j + MARK_ROWS);
			statements.push(
				db
					.prepare(
						`INSERT INTO render_site (did, variants, paths, next_due, queued_at)
						 VALUES ${rows.map(() => "(?, '[]', '[]', ?, ?)").join(', ')}
						 ON CONFLICT(did) DO UPDATE SET queued_at = excluded.queued_at`
					)
					.bind(...rows.flatMap((did) => [did, now, now]))
			);
		}
		await db.batch(statements);
		sent += fresh.length;
	}
	return sent;
}
