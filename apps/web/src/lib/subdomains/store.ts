// Subdomain claims in D1 (schema: migrations/subdomains). Only type imports, so the moderation
// script (scripts/subdomains-admin.ts) can run this file with plain Node.
import type { D1Database } from '@cloudflare/workers-types';

/** How long a released name stays reserved for its previous owner. */
export const HOLD_SECONDS = 30 * 24 * 60 * 60;

export type ClaimResult =
	{ ok: true; name: string; previous?: string } | { ok: false; reason: 'taken' | 'unavailable' };

export async function subdomainOwner(db: D1Database, name: string): Promise<string | undefined> {
	const row = await db
		.prepare('SELECT did FROM subdomains WHERE name = ?')
		.bind(name)
		.first<{ did: string }>();
	return row?.did ?? undefined;
}

export async function subdomainTaken(db: D1Database, name: string, did: string) {
	return !!(await db
		.prepare(
			`SELECT 1 FROM subdomains WHERE name = ?1 AND did <> ?2
UNION ALL SELECT 1 FROM subdomain_holds WHERE name = ?1 AND (did IS NULL OR did <> ?2)
AND (until IS NULL OR until > unixepoch())`
		)
		.bind(name, did)
		.first());
}

export async function subdomainOf(db: D1Database, did: string): Promise<string | undefined> {
	const row = await db
		.prepare('SELECT name FROM subdomains WHERE did = ?')
		.bind(did)
		.first<{ name: string }>();
	return row?.name ?? undefined;
}

// Statements shared by claim and release: the account's other name goes on hold, then is freed.
const HOLD_OLD = `INSERT INTO subdomain_holds (name, did, reason, until)
SELECT name, did, 'released', unixepoch() + ?3 FROM subdomains WHERE did = ?2 AND name = ?1
ON CONFLICT(name) DO UPDATE SET did = excluded.did, reason = excluded.reason, until = excluded.until`;
const DROP_OLD = 'DELETE FROM subdomains WHERE did = ?2 AND name = ?1';

/**
 * Claims `name` for `did`, releasing the account's previous name. One transaction (D1 batch):
 * UNIQUE(name) decides concurrent claims and the guard trigger refuses held names and banned
 * accounts; any failure rolls the whole change back, so the old name is kept. Validate the name
 * with rules.ts first.
 */
export async function claimSubdomain(
	db: D1Database,
	did: string,
	name: string,
	mode: 'claim' | 'claim-or-rename' | { previous: string } = 'claim-or-rename'
): Promise<ClaimResult> {
	const previous = await subdomainOf(db, did);
	if (typeof mode === 'object' && previous !== mode.previous)
		return { ok: false, reason: 'unavailable' };
	if (previous === name) return { ok: true, name };
	try {
		await db.batch([
			// Onboarding never releases another name, even if it was claimed in another tab.
			// UNIQUE(did) rejects the insert if the account already has a different name.
			...(previous && mode !== 'claim'
				? [db.prepare(HOLD_OLD).bind(previous, did, HOLD_SECONDS)]
				: []),
			previous && mode !== 'claim'
				? db
						.prepare(
							'UPDATE subdomains SET name = ?, created_at = unixepoch() WHERE did = ? AND name = ?'
						)
						.bind(name, did, previous)
				: db
						.prepare(
							`INSERT INTO subdomains (name, did, created_at)
SELECT ?1, ?2, unixepoch() WHERE NOT EXISTS (SELECT 1 FROM subdomains WHERE name = ?1 AND did = ?2)`
						)
						.bind(name, did),
			// Taking back one's own held name ends the hold.
			db
				.prepare(
					'DELETE FROM subdomain_holds WHERE name = ?1 AND did = ?2 AND EXISTS (SELECT 1 FROM subdomains WHERE name = ?1 AND did = ?2)'
				)
				.bind(name, did)
		]);
	} catch (err) {
		const message = String((err as Error)?.message ?? err);
		if (message.includes('subdomain unavailable')) return { ok: false, reason: 'unavailable' };
		if (/UNIQUE constraint/i.test(message)) return { ok: false, reason: 'taken' };
		throw err;
	}
	// Another request for the same account may have won in between.
	const now = await subdomainOf(db, did);
	if (now !== name) return { ok: false, reason: 'taken' };
	return { ok: true, name, previous };
}

/** Frees the account's name (held for the account for HOLD_SECONDS). Returns the old name. */
export async function releaseSubdomain(
	db: D1Database,
	did: string,
	expected?: string
): Promise<string | undefined> {
	const previous = await subdomainOf(db, did);
	if (!previous || (expected !== undefined && expected !== previous)) return;
	const [, removed] = await db.batch([
		db.prepare(HOLD_OLD).bind(previous, did, HOLD_SECONDS),
		db.prepare(DROP_OLD).bind(previous, did)
	]);
	return removed.meta?.changes === 0 ? undefined : previous;
}

/** Moderation: removes the name, keeps it from being claimed again, optionally bans the owner. */
export function revokeStatements(name: string, banOwner: boolean): [string, unknown[]][] {
	return [
		...(banOwner
			? ([
					[
						`INSERT OR IGNORE INTO subdomain_bans (did, created_at)
SELECT did, unixepoch() FROM subdomains WHERE name = ?1`,
						[name]
					]
				] as [string, unknown[]][])
			: []),
		[
			`INSERT INTO subdomain_holds (name, did, reason, until) VALUES (?1, NULL, 'revoked', NULL)
ON CONFLICT(name) DO UPDATE SET did = NULL, reason = 'revoked', until = NULL`,
			[name]
		],
		['DELETE FROM subdomains WHERE name = ?1', [name]]
	];
}

export async function revokeSubdomain(db: D1Database, name: string, banOwner = false) {
	await db.batch(
		revokeStatements(name, banOwner).map(([sql, params]) => db.prepare(sql).bind(...params))
	);
}
