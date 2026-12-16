/**
 * The re-render triggers (triggers.ts): changed records, new sites, gone accounts, the timer, the
 * save path, and the budgets that keep a bug from becoming a request storm.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqliteDatabase } from '@atmo-dev/contrail/sqlite';
import type { D1Database } from '@cloudflare/workers-types';

vi.mock('#lib/atproto/did-documents.ts', () => ({
	getDidDocument: async () => ({}),
	claimedHandle: () => undefined
}));

const {
	renderTick,
	enqueueSave,
	resetSaves,
	dailyLeft,
	TICK_BUDGET,
	EVENT_DELAY_S,
	SAVE_DELAY_S,
	SAVE_PER_DID,
	GONE_PER_TICK
} = await import('./triggers.ts');
const { pageKey, RENDER_VERSION } = await import('./render.ts');
/** The version after a bump: what `stored` wrote is then outdated. */
const NEXT = RENDER_VERSION + 1;
const { ensureRenderTables } = await import('./schema.ts');

const did = (n: number) => `did:plc:${String(n).padStart(24, 'a')}`;
const A = did(1);
const B = did(2);
const C = did(3);
const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = Date.parse('2026-12-09T12:00:00Z');

let index: D1Database;
let db: D1Database;
let messages: { body: { did: string; reason: string }; delaySeconds?: number }[];
let kv: { data: Map<string, string>; delete(key: string): Promise<void> };
const queue = {
	sendBatch: async (list: typeof messages) => void messages.push(...list)
};
const sentDids = () => messages.map((message) => message.body.did);
const tick = (now: number, extra: Partial<Parameters<typeof renderTick>[0]> = {}) =>
	renderTick({ index, db, queue, kv: kv as never, now, ...extra });

async function indexSchema() {
	await index.batch(
		[
			`CREATE TABLE record_versions (uri TEXT PRIMARY KEY, did TEXT, collection TEXT,
				operation TEXT, indexed_at INTEGER)`,
			'CREATE TABLE account_state (did TEXT PRIMARY KEY, active INTEGER, status TEXT, time_us INTEGER)',
			'CREATE TABLE records_card (did TEXT)',
			'CREATE TABLE records_page (did TEXT)',
			'CREATE TABLE records_atmoSite (did TEXT)'
		].map((sql) => index.prepare(sql))
	);
}

/** Contrail wrote a record of `who` at `at` (ms). */
async function wrote(
	who: string,
	at: number,
	collection = 'app.blento.card',
	operation = 'update'
) {
	await index
		.prepare('INSERT OR REPLACE INTO record_versions VALUES (?, ?, ?, ?, ?)')
		.bind(`at://${who}/${collection}/${at}`, who, collection, operation, at * 1000)
		.run();
}
const hasSite = (who: string) =>
	index.prepare('INSERT INTO records_card VALUES (?)').bind(who).run();
const account = (who: string, active: boolean, at: number, status: string | null = null) =>
	index
		.prepare('INSERT OR REPLACE INTO account_state VALUES (?, ?, ?, ?)')
		.bind(who, active ? 1 : 0, status, at * 1000)
		.run();

/** A rendered site in `render_site`, due at `due`, with stored copies. */
async function stored(who: string, due: number, paths = ['/', '!404']) {
	await ensureRenderTables(db);
	const list = paths.map((path) => ({ variant: 'c', path, etag: 'e' }));
	for (const entry of list) kv.data.set(pageKey(who, entry.variant, entry.path), 'html');
	await db
		.prepare(
			`INSERT OR REPLACE INTO render_site (did, variants, paths, rendered_at, render_version,
				next_due, queued_at, status) VALUES (?, '["c"]', ?, ?, ${RENDER_VERSION}, ?, NULL, 'ok')`
		)
		.bind(who, JSON.stringify(list), NOW - 2 * HOUR, due)
		.run();
}
const site = (who: string) =>
	db.prepare('SELECT * FROM render_site WHERE did = ?').bind(who).first<Record<string, unknown>>();
/** The render consumed the message (`renderSite` clears `queued_at`). */
const rendered = (who: string, due = NOW + 24 * HOUR) =>
	db
		.prepare('UPDATE render_site SET queued_at = NULL, next_due = ? WHERE did = ?')
		.bind(due, who)
		.run();

beforeEach(async () => {
	index = createSqliteDatabase(':memory:') as unknown as D1Database;
	db = createSqliteDatabase(':memory:') as unknown as D1Database;
	messages = [];
	kv = {
		data: new Map(),
		async delete(key) {
			this.data.delete(key);
		}
	};
	resetSaves();
	await indexSchema();
});

describe('timer', () => {
	it('a due site is enqueued once; a site not due is not', async () => {
		await stored(A, NOW - MIN);
		await stored(B, NOW + 2 * HOUR);
		const result = await tick(NOW);
		expect(result.timer).toBe(1);
		expect(messages).toEqual([{ body: { did: A, reason: 'timer' } }]);
		// Queued: not again while the render is pending (an hour).
		await tick(NOW + 5 * MIN);
		expect(messages).toHaveLength(1);
		expect((await site(A))!.queued_at).toBe(NOW);
		// A render that never cleared the mark: sent again after an hour.
		await tick(NOW + HOUR + MIN);
		expect(sentDids()).toEqual([A, A]);
	});

	it('gone sites are not due', async () => {
		await stored(A, NOW - MIN);
		await db.prepare("UPDATE render_site SET status = 'gone' WHERE did = ?").bind(A).run();
		expect((await tick(NOW)).timer).toBe(0);
	});

	it('at most 200 per tick, earliest first', async () => {
		for (let i = 0; i < 250; i++) await stored(did(100 + i), NOW - (i + 1) * MIN);
		const result = await tick(NOW);
		expect(result.timer).toBe(200);
		// The 200 most overdue: the last 200 made.
		expect(new Set(sentDids())).toEqual(
			new Set(Array.from({ length: 200 }, (_, i) => did(150 + i)))
		);
	});
});

describe('render version', () => {
	const setRow = (who: string, set: string) =>
		db.prepare(`UPDATE render_site SET ${set} WHERE did = ?`).bind(who).run();

	it('sites of another RENDER_VERSION are sent before the due ones, not yet due or not', async () => {
		await stored(A, NOW - 3 * HOUR); // current version, long overdue
		await stored(B, NOW + 20 * HOUR); // older version, not due
		await stored(C, NOW + 2 * HOUR); // older version, not due, earlier
		await setRow(A, `render_version = ${NEXT}`);
		const result = await tick(NOW, { renderVersion: NEXT });
		expect(result).toMatchObject({ version: 2, timer: 3 });
		expect(sentDids()).toEqual([C, B, A]);
		expect(messages.every((message) => message.body.reason === 'timer')).toBe(true);
		// Queued: not again while the renders are pending.
		expect((await tick(NOW + 5 * MIN, { renderVersion: NEXT })).timer).toBe(0);
		// Rendered with the new version: left to the timer.
		for (const who of [A, B, C]) {
			await rendered(who);
			await setRow(who, `render_version = ${NEXT}`);
		}
		expect((await tick(NOW + 10 * MIN, { renderVersion: NEXT })).timer).toBe(0);
		expect(messages).toHaveLength(3);
	});

	it('a site rendered while the tick runs (queued_at cleared) is not sent twice', async () => {
		await stored(A, NOW - MIN); // older version and due: in both passes
		await stored(B, NOW - MIN);
		await db.prepare('UPDATE render_site SET render_version = ? WHERE did = ?').bind(NEXT, B).run();
		// Between the two passes (when the tick counts what the first one sent) the consumer has
		// rendered A and cleared its mark; the due time is unchanged.
		const real = db;
		const racing = new Proxy(real, {
			get(target, key) {
				if (key !== 'prepare') return Reflect.get(target, key, target);
				return (sql: string) => {
					const statement = target.prepare(sql);
					if (!sql.includes('value + excluded.value')) return statement;
					return {
						bind: (...values: unknown[]) => ({
							run: async () => {
								await target.prepare('UPDATE render_site SET queued_at = NULL').run();
								return statement.bind(...values).run();
							}
						})
					};
				};
			}
		});
		const result = await tick(NOW, { renderVersion: NEXT, db: racing });
		expect(result).toMatchObject({ version: 1, timer: 2 });
		expect(sentDids()).toEqual([A, B]);
	});

	it('they take the timer budget first; the rest follows next tick', async () => {
		for (let i = 0; i < 5; i++) await stored(did(100 + i), NOW - MIN); // older version, due
		await stored(A, NOW - 3 * HOUR);
		await setRow(A, `render_version = ${NEXT}`);
		const first = await tick(NOW, { renderVersion: NEXT, timerBudget: 3 });
		expect(first).toMatchObject({ version: 3, timer: 3 });
		expect(sentDids()).not.toContain(A);
		const second = await tick(NOW + 5 * MIN, { renderVersion: NEXT, timerBudget: 3 });
		expect(second).toMatchObject({ version: 2, timer: 3 });
		expect(new Set(sentDids()).size).toBe(6);
	});

	it('the tick budget and the daily cap hold', async () => {
		for (let i = 0; i < 6; i++) await stored(did(100 + i), NOW + HOUR);
		expect((await tick(NOW, { renderVersion: NEXT, budget: 2 })).version).toBe(2);
		expect((await tick(NOW + MIN, { renderVersion: NEXT, cap: 3 })).version).toBe(1);
		const capped = await tick(NOW + 2 * MIN, { renderVersion: NEXT, cap: 3 });
		expect(capped).toMatchObject({ version: 0, timer: 0, capped: true });
		expect(messages).toHaveLength(3);
	});

	it('a failing site waits for its retry; gone and never-rendered sites are left alone', async () => {
		await stored(A, NOW + HOUR);
		await setRow(A, 'fail_count = 2');
		await stored(B, NOW + HOUR);
		await setRow(B, "status = 'gone'");
		await stored(C, NOW + HOUR);
		await setRow(C, 'rendered_at = NULL, render_version = NULL');
		expect((await tick(NOW, { renderVersion: NEXT })).timer).toBe(0);
		// The retry time of the failing site passed: sent, as an outdated one.
		const later = await tick(NOW + HOUR + MIN, { renderVersion: NEXT });
		expect(later).toMatchObject({ version: 1, timer: 2 });
		expect(sentDids()).toEqual([A, C]);
	});

	it('an outdated site whose account is gone is taken down, not rendered', async () => {
		await stored(A, NOW + HOUR);
		await account(A, false, NOW - 3 * HOUR, 'deleted');
		await db.prepare("INSERT INTO render_state VALUES ('last_sweep_ms', ?)").bind(NOW).run();
		const result = await tick(NOW, { renderVersion: NEXT });
		expect(result).toMatchObject({ version: 0, timer: 0, gone: 1 });
		expect(messages).toEqual([]);
	});
});

describe('changed records', () => {
	it('a changed record of a stored site enqueues its DID, delayed 60 s', async () => {
		await tick(NOW); // first tick: sets the cursor
		await stored(A, NOW + 24 * HOUR);
		await wrote(A, NOW + MIN);
		const result = await tick(NOW + 5 * MIN);
		expect(result.changed).toBe(1);
		expect(messages).toEqual([{ body: { did: A, reason: 'event' }, delaySeconds: EVENT_DELAY_S }]);
		// The cursor moved: the same change is not seen twice.
		await rendered(A);
		await tick(NOW + 10 * MIN);
		expect(messages).toHaveLength(1);
	});

	it('profile, publication, pronouns and page.atmo count; other collections do not', async () => {
		await tick(NOW);
		for (const who of [A, B, C]) await stored(who, NOW + 24 * HOUR);
		await wrote(A, NOW + MIN, 'app.bsky.actor.profile');
		await wrote(B, NOW + MIN, 'page.atmo.page', 'delete');
		await wrote(C, NOW + MIN, 'community.lexicon.calendar.rsvp');
		await tick(NOW + 5 * MIN);
		expect(sentDids().sort()).toEqual([A, B]);
	});

	it('a DID not in render_site with site records is a new site, sent first', async () => {
		await tick(NOW);
		await stored(A, NOW + 24 * HOUR);
		await wrote(A, NOW + MIN);
		await wrote(B, NOW + 2 * MIN);
		await hasSite(B);
		// C only wrote a profile and has no site records: not a site.
		await wrote(C, NOW + 2 * MIN, 'app.bsky.actor.profile');
		const result = await tick(NOW + 5 * MIN);
		expect(result).toMatchObject({ new: 1, changed: 1 });
		expect(messages.map((m) => m.body)).toEqual([
			{ did: B, reason: 'new' },
			{ did: A, reason: 'event' }
		]);
	});

	it('a change while a render is pending is sent again (that render may have read the old state)', async () => {
		await tick(NOW);
		await stored(A, NOW + 24 * HOUR);
		await wrote(A, NOW + MIN);
		await tick(NOW + 5 * MIN);
		await wrote(A, NOW + 6 * MIN);
		await tick(NOW + 7 * MIN);
		expect(sentDids()).toEqual([A, A]);
		// No change: nothing.
		await tick(NOW + 12 * MIN);
		expect(messages).toHaveLength(2);
	});
});

describe('gone accounts', () => {
	it('a deactivated or deleted account: keys deleted, status gone, never rendered', async () => {
		await tick(NOW);
		await stored(A, NOW - MIN, ['/', '/about', '!404']);
		await stored(B, NOW + HOUR);
		await account(A, false, NOW + MIN, 'deleted');
		const result = await tick(NOW + 5 * MIN);
		expect(result.gone).toBe(1);
		expect([...kv.data.keys()].filter((key) => key.includes(A))).toEqual([]);
		expect([...kv.data.keys()].filter((key) => key.includes(B))).toHaveLength(2);
		expect(await site(A)).toMatchObject({ status: 'gone', paths: '[]' });
		// Not due on the timer, and a record change of an inactive account sends nothing.
		await wrote(A, NOW + 6 * MIN);
		await tick(NOW + 10 * MIN);
		expect(sentDids()).not.toContain(A);
	});

	it('an account active again is rendered again', async () => {
		await tick(NOW);
		await stored(A, NOW + HOUR);
		await account(A, false, NOW + MIN, 'takendown');
		await tick(NOW + 5 * MIN);
		await account(A, true, NOW + 20 * MIN);
		const result = await tick(NOW + 25 * MIN);
		expect(result.revived).toBe(1);
		expect(messages.map((m) => m.body)).toEqual([{ did: A, reason: 'new' }]);
		expect((await site(A))!.status).toBe('ok');
	});

	it('a save of a gone account sends nothing while it is inactive', async () => {
		await stored(A, NOW + HOUR);
		await hasSite(A);
		await account(A, false, NOW, 'deactivated');
		const sent = await enqueueSave(platform(), A);
		expect(sent).toBe(0);
	});
});

const platform = () =>
	({
		env: { DB: index, RENDER_DB: db, RENDER_QUEUE: queue },
		ctx: { waitUntil: () => {} }
	}) as unknown as App.Platform;

describe('save', () => {
	it('a save enqueues the owner, a few seconds later; the other writes of the save add nothing', async () => {
		await stored(A, NOW + HOUR);
		expect(await enqueueSave(platform(), A)).toBe(1);
		expect(messages).toEqual([{ body: { did: A, reason: 'save' }, delaySeconds: SAVE_DELAY_S }]);
		expect(await enqueueSave(platform(), A)).toBeUndefined();
		expect(messages).toHaveLength(1);
	});

	it('a first save of a new site (site records in the index) enqueues it', async () => {
		await hasSite(B);
		expect(await enqueueSave(platform(), B)).toBe(1);
	});

	it('an account with no site (a Bluesky post, an RSVP) is not enqueued', async () => {
		expect(await enqueueSave(platform(), C)).toBe(0);
		expect(messages).toEqual([]);
	});

	it('no queue (blento.app): nothing', async () => {
		const p = { env: { DB: index } } as unknown as App.Platform;
		expect(await enqueueSave(p, A)).toBe(0);
	});
});

describe('after review', () => {
	it('F1: one account cannot use more than its own saves a day; others still can', async () => {
		await stored(A, NOW + HOUR);
		await stored(B, NOW + HOUR);
		let sent = 0;
		for (let i = 0; i < SAVE_PER_DID + 20; i++) {
			resetSaves();
			sent += (await enqueueSave(platform(), A)) ?? 0;
			await rendered(A);
		}
		expect(sent).toBe(SAVE_PER_DID);
		resetSaves();
		expect(await enqueueSave(platform(), B)).toBe(1);
		// The cron's daily budget is untouched by saves.
		expect(await dailyLeft(db, Date.now())).toBe(10_000);
	});

	it('F1: a save that sends nothing (already queued) costs nothing', async () => {
		await stored(A, NOW + HOUR);
		await enqueueSave(platform(), A);
		for (let i = 0; i < 5; i++) {
			resetSaves();
			expect(await enqueueSave(platform(), A)).toBe(0);
		}
		const day = new Date().toISOString().slice(0, 10);
		const row = await db
			.prepare('SELECT value FROM render_state WHERE key = ?')
			.bind(`save:${day}:${A}`)
			.first<{ value: number }>();
		expect(row!.value).toBe(1);
	});

	it('F2: an account event the index took in late (old time_us) is still seen', async () => {
		await tick(NOW);
		await stored(A, NOW + 24 * HOUR);
		// Deleted three hours ago, ingested only now.
		await account(A, false, NOW - 3 * HOUR, 'deleted');
		// Not in the event window; the hourly sweep finds it.
		expect((await tick(NOW + 5 * MIN)).gone).toBe(0);
		const result = await tick(NOW + 65 * MIN);
		expect(result.gone).toBe(1);
		expect((await site(A))!.status).toBe('gone');
	});

	it('F2: a due site whose account is gone is taken down, not renewed', async () => {
		await tick(NOW);
		await stored(A, NOW + 24 * HOUR);
		await account(A, false, NOW - 3 * HOUR, 'takendown');
		// The sweep ran (and missed nothing) within the hour; the timer catches it.
		await db.prepare('UPDATE render_site SET next_due = ? WHERE did = ?').bind(NOW, A).run();
		await db
			.prepare("INSERT OR REPLACE INTO render_state VALUES ('last_sweep_ms', ?)")
			.bind(NOW + 4 * MIN)
			.run();
		const result = await tick(NOW + 5 * MIN);
		expect(result).toMatchObject({ gone: 1, timer: 0 });
	});

	it('F3: throttled and desynchronized accounts keep their site', async () => {
		await tick(NOW);
		await stored(A, NOW + 24 * HOUR);
		await stored(B, NOW + 24 * HOUR);
		await account(A, false, NOW + MIN, 'throttled');
		await account(B, false, NOW + MIN, 'desynchronized');
		await wrote(A, NOW + MIN);
		const result = await tick(NOW + 5 * MIN);
		expect(result).toMatchObject({ gone: 0, changed: 1 });
		expect((await site(B))!.status).toBe('ok');
	});

	it('F5: with no budget left the cursor does not move', async () => {
		await tick(NOW);
		for (let i = 0; i < 6; i++) {
			await stored(did(100 + i), NOW + 24 * HOUR);
			await wrote(did(100 + i), NOW + MIN);
		}
		await db.prepare("INSERT INTO render_state VALUES ('enqueued:2026-12-09', 9997)").run();
		expect((await tick(NOW + 5 * MIN)).changed).toBe(3);
		// Capped: nothing sent, nothing passed over. The next day: the other three.
		expect((await tick(NOW + 10 * MIN)).changed).toBe(0);
		await tick(NOW + 24 * HOUR);
		expect(new Set(sentDids()).size).toBe(6);
	});

	it('F5: one index batch is not passed over unless larger than a whole tick', async () => {
		await tick(NOW);
		for (let i = 0; i < 20; i++) {
			await stored(did(100 + i), NOW + 24 * HOUR);
			await wrote(did(100 + i), NOW + MIN);
		}
		// 250 due timers would use the rest of the budget; the batch still comes through.
		const first = await tick(NOW + 5 * MIN);
		expect(first.changed).toBe(20);
	});

	it(`F6: at most ${GONE_PER_TICK} sites taken down per tick; the rest next tick`, async () => {
		await tick(NOW);
		for (let i = 0; i < GONE_PER_TICK + 10; i++) {
			await stored(did(100 + i), NOW + 24 * HOUR);
			await account(did(100 + i), false, NOW + MIN, 'deleted');
		}
		expect((await tick(NOW + 5 * MIN)).gone).toBe(GONE_PER_TICK);
		expect((await tick(NOW + 10 * MIN)).gone).toBe(10);
	});
});

describe('budgets', () => {
	it(`at most ${TICK_BUDGET} messages per tick, events first; the rest next tick`, async () => {
		await tick(NOW);
		// 250 changed sites and 250 due ones.
		for (let i = 0; i < 250; i++) {
			await stored(did(100 + i), NOW + 24 * HOUR);
			await wrote(did(100 + i), NOW + MIN + i);
			await stored(did(500 + i), NOW - MIN);
		}
		const first = await tick(NOW + 5 * MIN);
		expect(first.changed).toBe(250);
		expect(first.timer).toBe(50);
		expect(messages).toHaveLength(TICK_BUDGET);
		const second = await tick(NOW + 10 * MIN);
		expect(second.timer).toBe(200);
	});

	it('changed records over the budget are left for the next tick (cursor)', async () => {
		await tick(NOW);
		for (let i = 0; i < 20; i++) {
			await stored(did(100 + i), NOW + 24 * HOUR);
			await wrote(did(100 + i), NOW + MIN + i);
		}
		const first = await tick(NOW + 5 * MIN, { budget: 8 });
		expect(first).toMatchObject({ changed: 8, behind: true });
		const second = await tick(NOW + 10 * MIN, { budget: 8 });
		const third = await tick(NOW + 15 * MIN, { budget: 8 });
		expect(second.changed + third.changed).toBe(12);
		expect(new Set(sentDids()).size).toBe(20);
	});

	it('one index batch (one timestamp) larger than the budget does not stall the cursor', async () => {
		await tick(NOW);
		for (let i = 0; i < 20; i++) {
			await stored(did(100 + i), NOW + 24 * HOUR);
			await wrote(did(100 + i), NOW + MIN);
		}
		await stored(A, NOW + 24 * HOUR);
		await wrote(A, NOW + 2 * MIN);
		const first = await tick(NOW + 5 * MIN, { budget: 8 });
		expect(first.changed).toBe(8);
		// The rest of that batch is passed over; the later change is not.
		await tick(NOW + 10 * MIN, { budget: 8 });
		expect(sentDids()).toContain(A);
	});

	it('the daily cap holds across ticks and save', async () => {
		for (let i = 0; i < 30; i++) await stored(did(100 + i), NOW - MIN);
		const first = await tick(NOW, { cap: 10 });
		expect(first).toMatchObject({ timer: 10, capped: true });
		for (let i = 0; i < 30; i++) await rendered(did(100 + i), NOW);
		expect((await tick(NOW + 5 * MIN, { cap: 10 })).timer).toBe(0);
		expect(messages).toHaveLength(10);
		expect(await dailyLeft(db, NOW, 10)).toBe(0);
		// The next day: again.
		expect((await tick(NOW + 24 * HOUR, { cap: 10 })).timer).toBe(10);
	});

	it('a broken index (no tables) does not throw; the timer still runs', async () => {
		index = createSqliteDatabase(':memory:') as unknown as D1Database;
		await stored(A, NOW - MIN);
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect((await tick(NOW)).timer).toBe(1);
		error.mockRestore();
	});
});
