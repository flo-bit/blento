/**
 * The page store's tables (planning/page-cache.md §2) in their own D1 database, `RENDER_DB`. Not
 * in the index (`DB`): that database is replaced with each index generation (`contrail backfill
 * --alluvium` into a new one), and the render state (stored paths, §9 history) must outlive it.
 *
 * Created on first use (`CREATE … IF NOT EXISTS`, one batch), like Contrail's tables: no
 * migration to apply by hand. Only the render routes call it, never a visitor's request.
 *
 * Differences from the design's schema: `paths` holds each stored copy with its ETag (so an
 * unchanged render needs no KV read); `ok_deps` the short hashes of the dependencies that
 * answered in the stored copies, and `failing` since when each failing one fails (§9).
 */
import type { D1Database } from '@cloudflare/workers-types';

export const RENDER_SCHEMA = [
	`CREATE TABLE IF NOT EXISTS render_site (
		did TEXT PRIMARY KEY,
		variants TEXT NOT NULL,
		paths TEXT NOT NULL,
		rendered_at INTEGER,
		render_version INTEGER,
		next_due INTEGER NOT NULL,
		queued_at INTEGER,
		fail_count INTEGER NOT NULL DEFAULT 0,
		failing TEXT,
		deps_hash TEXT,
		ok_deps TEXT,
		status TEXT NOT NULL DEFAULT 'ok'
	)`,
	`CREATE TABLE IF NOT EXISTS render_dep (
		did TEXT NOT NULL,
		collection TEXT NOT NULL,
		rkey TEXT NOT NULL DEFAULT '',
		site TEXT NOT NULL,
		PRIMARY KEY (did, collection, rkey, site)
	) WITHOUT ROWID`,
	'CREATE INDEX IF NOT EXISTS render_dep_site ON render_dep(site)',
	'CREATE INDEX IF NOT EXISTS render_site_due ON render_site(next_due)',
	// Small state of the re-render triggers (triggers.ts): the changed-records cursor and the
	// daily enqueue counter.
	`CREATE TABLE IF NOT EXISTS render_state (
		key TEXT PRIMARY KEY,
		value INTEGER NOT NULL
	)`
];

const ready = new WeakSet<D1Database>();

export async function ensureRenderTables(db: D1Database): Promise<void> {
	if (ready.has(db)) return;
	await db.batch(RENDER_SCHEMA.map((sql) => db.prepare(sql)));
	ready.add(db);
}
