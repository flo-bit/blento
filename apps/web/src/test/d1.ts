// A small D1 stand-in over node:sqlite for unit tests: prepare/bind/first/run/all, and batch()
// as one transaction (like D1). Every call yields to the event loop first, so concurrent
// callers interleave between statements the way separate Worker requests do.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import type { D1Database } from '@cloudflare/workers-types';

type Bound = { sql: string; params: unknown[] };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

export function sqliteD1(migrationsDir?: URL): { db: D1Database; sqlite: DatabaseSync } {
	const sqlite = new DatabaseSync(':memory:');
	for (const file of migrationsDir ? readdirSync(migrationsDir).sort() : []) {
		sqlite.exec(readFileSync(new URL(file, migrationsDir!), 'utf8'));
	}

	// D1 accepts both ?NNN and plain ? placeholders; node:sqlite binds ?NNN by index too, but
	// expanding keeps repeated ?1 references simple.
	const prepared = ({ sql, params }: Bound) => {
		const values: unknown[] = [];
		const expanded = /\?\d/.test(sql)
			? sql.replace(/\?(\d+)/g, (_m, n: string) => (values.push(params[Number(n) - 1]), '?'))
			: (values.push(...params), sql);
		const stmt = sqlite.prepare(expanded);
		const args = values as never[];
		return {
			get: () => stmt.get(...args) ?? null,
			all: () => stmt.all(...args),
			run: () => stmt.run(...args)
		};
	};

	const statement = (bound: Bound) => ({
		...bound,
		bind: (...params: unknown[]) => statement({ sql: bound.sql, params }),
		first: async () => (await tick(), prepared(bound).get()),
		all: async () => (await tick(), { results: prepared(bound).all() }),
		run: async () => (await tick(), prepared(bound).run())
	});

	const db = {
		prepare: (sql: string) => statement({ sql, params: [] }),
		batch: async (statements: Bound[]) => {
			await tick();
			sqlite.exec('BEGIN');
			try {
				const results = statements.map((bound) => prepared(bound).run());
				sqlite.exec('COMMIT');
				return results;
			} catch (err) {
				sqlite.exec('ROLLBACK');
				throw err;
			}
		}
	} as unknown as D1Database;
	return { db, sqlite };
}
