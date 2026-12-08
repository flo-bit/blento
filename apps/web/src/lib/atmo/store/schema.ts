/**
 * The page store's tables in the index database (`DB`, next to Contrail's), planning/page-cache.md
 * §2. Created on first use, like Contrail's own tables (`ensureInit`), not by a migration: `DB` is
 * rebuilt for each index generation (`contrail backfill --alluvium` into a new database), has no
 * `migrations_dir`, and a migration would have to be applied again by hand to every generation.
 * Every statement is `IF NOT EXISTS`, so running it again changes nothing.
 *
 * Differences from the design's schema: `paths` holds each stored copy with its ETag (so an
 * unchanged render needs no KV read), and `ok_deps` the short hashes of the dependencies that
 * were read in the stored render (for §9: a new render may not replace it when one of those
 * fails now).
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
		failing_since INTEGER,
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
	'CREATE INDEX IF NOT EXISTS render_site_due ON render_site(next_due)'
];

const ready = new WeakSet<D1Database>();

export async function ensureRenderTables(db: D1Database): Promise<void> {
	if (ready.has(db)) return;
	await db.batch(RENDER_SCHEMA.map((sql) => db.prepare(sql)));
	ready.add(db);
}
