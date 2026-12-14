import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import type { D1Database } from '@cloudflare/workers-types';
import { sqliteD1 } from '../../test/d1';
import {
	HOLD_SECONDS,
	claimSubdomain,
	releaseSubdomain,
	revokeSubdomain,
	subdomainOf,
	subdomainOwner
} from './store';

let db: D1Database;
let sqlite: DatabaseSync;
beforeEach(() => {
	({ db, sqlite } = sqliteD1(new URL('../../../migrations/subdomains/', import.meta.url)));
});
afterEach(() => sqlite.close());

const alice = 'did:plc:alice';
const bob = 'did:plc:bob';

describe('subdomain claims', () => {
	it('claims, renames (freeing the old name for others after the hold) and releases', async () => {
		expect(await claimSubdomain(db, alice, 'alice')).toEqual({ ok: true, name: 'alice' });
		expect(await claimSubdomain(db, alice, 'alice')).toEqual({ ok: true, name: 'alice' });
		expect(await claimSubdomain(db, alice, 'alicia')).toEqual({
			ok: true,
			name: 'alicia',
			previous: 'alice'
		});
		expect(await subdomainOwner(db, 'alice')).toBeUndefined();
		expect(await subdomainOf(db, alice)).toBe('alicia');

		// The old name is held for its previous owner…
		expect(await claimSubdomain(db, bob, 'alice')).toEqual({ ok: false, reason: 'unavailable' });
		// …who can take it back, which ends the hold.
		expect((await claimSubdomain(db, alice, 'alice')).ok).toBe(true);
		expect(await claimSubdomain(db, bob, 'alicia')).toEqual({ ok: false, reason: 'unavailable' });

		expect(await releaseSubdomain(db, alice)).toBe('alice');
		expect(await subdomainOf(db, alice)).toBeUndefined();
		expect(await subdomainOwner(db, 'alice')).toBeUndefined();
		expect(await claimSubdomain(db, bob, 'alice')).toEqual({ ok: false, reason: 'unavailable' });

		// After the hold expires anyone can claim it.
		sqlite.exec(`UPDATE subdomain_holds SET until = unixepoch() - 1`);
		expect((await claimSubdomain(db, bob, 'alice')).ok).toBe(true);
		expect(HOLD_SECONDS).toBe(30 * 24 * 3600);
	});

	it('gives a contested name to exactly one of many concurrent claimants', async () => {
		const dids = Array.from({ length: 25 }, (_, i) => `did:plc:user${i}`);
		const results = await Promise.all(dids.map((did) => claimSubdomain(db, did, 'popular')));
		expect(results.filter((r) => r.ok)).toHaveLength(1);
		expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.reason === 'taken')).toBe(true);
		const owner = await subdomainOwner(db, 'popular');
		expect(dids[results.findIndex((r) => r.ok)]).toBe(owner);
		const rows = sqlite.prepare('SELECT count(*) AS n FROM subdomains').get() as { n: number };
		expect(rows.n).toBe(1);
	});

	it('keeps one name per account when the same account claims several at once', async () => {
		const names = ['one', 'two', 'three', 'four'];
		const results = await Promise.all(names.map((name) => claimSubdomain(db, alice, name)));
		expect(results.some((r) => r.ok)).toBe(true);
		const rows = sqlite.prepare('SELECT name FROM subdomains WHERE did = ?').all(alice);
		expect(rows).toHaveLength(1);
	});

	it('only one concurrent rename can replace a confirmed previous name', async () => {
		await claimSubdomain(db, alice, 'original');
		const results = await Promise.all(
			['first', 'second'].map((name) => claimSubdomain(db, alice, name, { previous: 'original' }))
		);
		expect(results.filter((r) => r.ok)).toHaveLength(1);
		const current = await subdomainOf(db, alice);
		expect(['first', 'second']).toContain(current);
		expect(await releaseSubdomain(db, alice, 'original')).toBeUndefined();
		expect(await subdomainOf(db, alice)).toBe(current);
	});

	it('a failed rename keeps the old name', async () => {
		await claimSubdomain(db, bob, 'taken');
		await claimSubdomain(db, alice, 'mine');
		expect(await claimSubdomain(db, alice, 'taken')).toEqual({ ok: false, reason: 'taken' });
		expect(await subdomainOf(db, alice)).toBe('mine');
	});

	it('revoke removes the name for good; --ban keeps the owner from claiming another', async () => {
		await claimSubdomain(db, alice, 'spam');
		await revokeSubdomain(db, 'spam');
		expect(await subdomainOwner(db, 'spam')).toBeUndefined();
		expect(await claimSubdomain(db, alice, 'spam')).toEqual({ ok: false, reason: 'unavailable' });
		expect(await claimSubdomain(db, bob, 'spam')).toEqual({ ok: false, reason: 'unavailable' });
		expect((await claimSubdomain(db, alice, 'other')).ok).toBe(true);

		// Writing around the app (UPDATE in place) cannot bypass the hold either.
		expect(() => sqlite.exec(`UPDATE subdomains SET name = 'spam' WHERE name = 'other'`)).toThrow(
			/subdomain unavailable/
		);
		await revokeSubdomain(db, 'other', true);
		expect(await claimSubdomain(db, alice, 'third')).toEqual({ ok: false, reason: 'unavailable' });
		expect((await claimSubdomain(db, bob, 'third')).ok).toBe(true);
	});
});
