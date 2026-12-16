/**
 * What re-renders a stored site (planning/page-cache.md §4, §6, §9). Run by the cron after
 * `contrail.ingest` (`api/cron`), and by the write path after a save:
 *
 * 1. **Changed records:** the DIDs whose site records (`page.atmo.*`, `app.blento.*`, profile,
 *    pronouns, publication) the index wrote since the last tick: Contrail's `record_versions`
 *    (indexed on `operation, indexed_at`; it has deletes too, which `records_*` lose). A DID not
 *    in `render_site` is a new site and goes first. Saved where the tick stopped (`render_state`).
 * 2. **Accounts:** a site whose account the index saw deleted, deactivated or taken down
 *    (Contrail's `account_state`, from `#account`) is `gone`: its keys are deleted, nothing
 *    renders it. A site whose account is active again is rendered again.
 * 3. **Timer:** sites whose `next_due` passed (the 24 h safety, external data, retries). Sites
 *    whose copies an older `RENDER_VERSION` made go first, so a deploy that bumps it refills the
 *    store by itself, within the same budgets.
 *
 * Budgets: at most `TICK_BUDGET` messages per tick and `DAILY_CAP` a day (counted in
 * `render_state`); saves have their own, `SAVE_PER_DID` per account and `SAVE_DAILY_CAP` in all;
 * at most `GONE_PER_TICK` sites taken down per tick. A bug cannot turn into a request storm
 * towards PDSes. Event-driven messages wait `EVENT_DELAY_S` (the AppView indexes a few seconds
 * after Jetstream).
 *
 * Not here yet (the rest of §4): the Jetstream stream of referenced accounts' records and
 * `#identity`, and the Constellation probes. The 24 h timer covers them meanwhile.
 */
import type { D1Database, KVNamespace } from '@cloudflare/workers-types';
import { ensureRenderTables } from './schema.ts';
import { enqueue, IN_CHUNK, type RenderMessage, type RenderQueue } from './queue.ts';
import { markGone, RENDER_VERSION } from './render.ts';

/** Messages per cron tick (§4). */
export const TICK_BUDGET = 300;
/** Timer messages per tick, within `TICK_BUDGET`. */
export const TIMER_BUDGET = 200;
/** Messages a day from these triggers (§4's soft limit on renders). */
export const DAILY_CAP = 10_000;
/** Saves a day, all accounts together: their own budget, so saves cannot starve the cron. */
export const SAVE_DAILY_CAP = 3000;
/** Saves a day of one account (each is a render of the whole site). */
export const SAVE_PER_DID = 100;
/** Sites marked gone per tick: each deletes a few KV keys, within one invocation's limits. */
export const GONE_PER_TICK = 100;
/**
 * `#account` states that take a site down. `throttled` and `desynchronized` are passing relay
 * states: the site stays.
 */
export const GONE_STATUSES = ['deleted', 'deactivated', 'takendown', 'suspended'];
/** Every inactive account in the index is checked this often (F2: events that arrive late). */
const SWEEP_EVERY_MS = 3600_000;
/** Event-driven messages wait this long (§4). */
export const EVENT_DELAY_S = 60;
/**
 * A save: the message waits this long, and another write of the same account within it adds no
 * message. A save is many writes; the render starts after the last of them landed.
 */
export const SAVE_DELAY_S = 10;
/**
 * An event is sent even for a site already queued: that render may have read the state before
 * the change, and renders are idempotent (the budget bounds them).
 */
const EVENT_STALE_MS = 0;
/** A timer re-sends a site queued longer ago than this. */
const TIMER_STALE_MS = 3600_000;
/** On the first tick (no cursor): changes of this long ago. */
const FIRST_LOOKBACK_MS = 10 * 60_000;
/** Account events are looked at again this long after the last tick (they arrive late). */
const ACCOUNT_LOOKBACK_MS = 3600_000;
/** Rows of `record_versions` read per tick. */
const CHANGED_ROWS = 2000;

/** The collections a site's own render reads (§3, own records). */
export const SITE_COLLECTIONS = [
	'page.atmo.site',
	'page.atmo.page',
	'app.blento.card',
	'app.blento.page',
	'app.blento.section',
	'app.blento.node',
	'app.bsky.actor.profile',
	'app.nearhorizon.actor.pronouns',
	'site.standard.publication'
];

const CURSOR = 'changed_since_us';
const LAST_TICK = 'last_tick_ms';
const LAST_SWEEP = 'last_sweep_ms';
const day = (now: number) => new Date(now).toISOString().slice(0, 10);
const dayKey = (now: number) => `enqueued:${day(now)}`;
/** All saves of a day, and one account's: `save:<day>`, `save:<day>:<did>`. */
const saveKey = (now: number, did?: string) => `save:${day(now)}${did ? `:${did}` : ''}`;
const goneSql = GONE_STATUSES.map((status) => `'${status}'`).join(', ');

async function getState(db: D1Database, key: string): Promise<number | undefined> {
	const row = await db
		.prepare('SELECT value FROM render_state WHERE key = ?')
		.bind(key)
		.first<{ value: number }>();
	return row ? Number(row.value) : undefined;
}

function setState(db: D1Database, key: string, value: number) {
	return db
		.prepare(
			'INSERT INTO render_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
		)
		.bind(key, value);
}

/** Messages sent today, and how many more the daily cap allows. */
export async function dailyLeft(db: D1Database, now: number, cap = DAILY_CAP): Promise<number> {
	await ensureRenderTables(db);
	return Math.max(0, cap - ((await getState(db, dayKey(now))) ?? 0));
}

/**
 * Adds one to the counter `key` unless it reached `cap`, in one statement (no read-then-write
 * race between isolates). True when it was below.
 */
async function takeOne(db: D1Database, key: string, cap: number): Promise<boolean> {
	if (cap <= 0) return false;
	const row = await db
		.prepare(
			`INSERT INTO render_state (key, value) VALUES (?, 1)
			 ON CONFLICT(key) DO UPDATE SET value = value + 1 WHERE value < ?
			 RETURNING value`
		)
		.bind(key, cap)
		.first<{ value: number }>();
	return !!row;
}

/** Gives back what `takeOne` took (a save that sent nothing after all). */
function giveBack(db: D1Database, key: string) {
	return db.prepare('UPDATE render_state SET value = value - 1 WHERE key = ?').bind(key);
}

async function countSent(db: D1Database, now: number, sent: number) {
	if (!sent) return;
	await db
		.prepare(
			'INSERT INTO render_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = value + excluded.value'
		)
		.bind(dayKey(now), sent)
		.run();
}

/** `enqueue` within the daily cap, counted. */
async function capped(
	db: D1Database,
	queue: RenderQueue,
	dids: string[],
	reason: RenderMessage['reason'],
	options: { now: number; max: number; stale?: number; delaySeconds?: number; cap?: number }
): Promise<number> {
	const max = Math.min(options.max, await dailyLeft(db, options.now, options.cap));
	if (max <= 0 || !dids.length) return 0;
	const sent = await enqueue(db, queue, dids, reason, { ...options, max });
	await countSent(db, options.now, sent);
	return sent;
}

// --- the cron tick ---------------------------------------------------------------------------------

export interface TickResult {
	/** Sites enqueued: new, changed, reactivated, timer. */
	new: number;
	changed: number;
	revived: number;
	timer: number;
	/** Of `timer`: sites rendered by another `RENDER_VERSION`, sent before the due ones. */
	version: number;
	/** Sites whose account went away (keys deleted). */
	gone: number;
	/** Daily cap reached: nothing more is sent today. */
	capped: boolean;
	/** True when there were more changed records than this tick took. */
	behind: boolean;
}

export interface TickOptions {
	/** The index (`DB`): `record_versions`, `account_state`, `records_*`. */
	index: D1Database;
	/** `RENDER_DB`. */
	db: D1Database;
	queue: RenderQueue;
	/** `PAGES`, for deleting the copies of a gone site. */
	kv?: KVNamespace;
	now?: number;
	budget?: number;
	timerBudget?: number;
	cap?: number;
	/** The version stored copies should have; tests only. */
	renderVersion?: number;
}

/** One cron tick of the triggers. Never throws for an index that lacks a table. */
export async function renderTick(options: TickOptions): Promise<TickResult> {
	const { index, db, queue, kv } = options;
	const now = options.now ?? Date.now();
	await ensureRenderTables(db);
	const result: TickResult = {
		new: 0,
		changed: 0,
		revived: 0,
		timer: 0,
		version: 0,
		gone: 0,
		capped: false,
		behind: false
	};
	let left = Math.min(options.budget ?? TICK_BUDGET, await dailyLeft(db, now, options.cap));
	const lastTick = (await getState(db, LAST_TICK)) ?? now - FIRST_LOOKBACK_MS;

	// 1. Changed records, up to the budget; the cursor stops where the budget did.
	const since = (await getState(db, CURSOR)) ?? (now - FIRST_LOOKBACK_MS) * 1000;
	const changed = await changedDids(index, since, now * 1000, left, options.budget ?? TICK_BUDGET);
	result.behind = changed.behind;
	let goneLeft = GONE_PER_TICK;
	/** Marks the `ok` sites among `dids` gone, within `GONE_PER_TICK`. */
	const takeDown = async (dids: string[], why: (did: string) => string) => {
		const rows = await siteRows(db, dids);
		for (const did of dids) {
			if (rows.get(did) !== 'ok') continue;
			if (goneLeft <= 0) {
				result.behind = true;
				return;
			}
			goneLeft--;
			await markGone(kv, db, did);
			console.log(`render gone ${did}: ${why(did)}`);
			result.gone++;
		}
	};
	// An account the index knows as gone is never rendered from here; its site goes.
	const inactive = await inactiveAccounts(index, changed.dids);
	await takeDown([...inactive.keys()], (did) => `account ${inactive.get(did)}`);
	const active = changed.dids.filter((did) => !inactive.has(did));
	if (active.length) {
		const rows = await siteRows(db, active);
		const known = active.filter((did) => rows.get(did) === 'ok');
		const gone = active.filter((did) => rows.get(did) === 'gone');
		const unknown = active.filter((did) => !rows.has(did));
		// A DID the store has never seen, or gave up on, is a site only with site records.
		const sites = await withSiteRecords(index, [...unknown, ...gone]);
		const fresh = unknown.filter((did) => sites.has(did));
		const back = gone.filter((did) => sites.has(did));
		await revive(db, back);
		const send = async (dids: string[], reason: RenderMessage['reason']) => {
			const sent = await capped(db, queue, dids, reason, {
				now,
				max: left,
				stale: EVENT_STALE_MS,
				delaySeconds: EVENT_DELAY_S,
				cap: options.cap
			});
			left -= sent;
			return sent;
		};
		result.new = await send([...fresh, ...back], 'new');
		result.changed = await send(known, 'event');
	}
	await setState(db, CURSOR, changed.cursor).run();

	// 2. Accounts: gone, or back. Idempotent, so a window overlapping the last tick is fine.
	const accounts = await accountChanges(index, (lastTick - ACCOUNT_LOOKBACK_MS) * 1000);
	// F2: an event the index took in late carries an old `time_us` and is not in that window. Every
	// inactive account is looked at once an hour; the timer's DIDs are checked below as well.
	const lastSweep = (await getState(db, LAST_SWEEP)) ?? 0;
	if (now - lastSweep >= SWEEP_EVERY_MS) {
		const all = await inactiveAll(index);
		for (const [did, status] of all) {
			if (!accounts.some((account) => account.did === did))
				accounts.push({ did, active: false, status });
		}
		await setState(db, LAST_SWEEP, now).run();
	}
	if (accounts.length) {
		const gone = accounts.filter(
			(account) => !account.active && GONE_STATUSES.includes(account.status ?? '')
		);
		const status = new Map(gone.map((account) => [account.did, account.status]));
		await takeDown(
			gone.map((account) => account.did),
			(did) => `account ${status.get(did)}`
		);
		const rows = await siteRows(
			db,
			accounts.filter((account) => account.active).map((account) => account.did)
		);
		const back = accounts
			.filter((account) => account.active && rows.get(account.did) === 'gone')
			.map((account) => account.did);
		if (back.length) {
			await revive(db, back);
			const sent = await capped(db, queue, back, 'new', {
				now,
				max: left,
				stale: EVENT_STALE_MS,
				delaySeconds: EVENT_DELAY_S,
				cap: options.cap
			});
			result.revived = sent;
			left -= sent;
		}
	}

	// 3. Timer: first the sites an older RENDER_VERSION rendered (their copies are not served any
	// more, so every view is a live render), then the due ones. A site whose last render failed
	// waits for its `next_due` like any other, so a failing site is not sent every tick.
	const timerMax = Math.min(left, options.timerBudget ?? TIMER_BUDGET);
	if (timerMax > 0) {
		const version = options.renderVersion ?? RENDER_VERSION;
		const waiting = "status = 'ok' AND (queued_at IS NULL OR queued_at < ?)";
		const { results: outdated } = await db
			.prepare(
				`SELECT did FROM render_site WHERE ${waiting} AND rendered_at IS NOT NULL
				 AND render_version IS NOT ? AND (fail_count = 0 OR next_due <= ?)
				 ORDER BY next_due LIMIT ?`
			)
			.bind(now - TIMER_STALE_MS, version, now, timerMax)
			.all<{ did: string }>();
		const { results } = await db
			.prepare(
				`SELECT did FROM render_site WHERE ${waiting} AND next_due <= ?
				 ORDER BY next_due LIMIT ?`
			)
			.bind(now - TIMER_STALE_MS, now, timerMax)
			.all<{ did: string }>();
		const first = outdated.map((row) => row.did);
		// Without the first pass's DIDs: a consumer may already have rendered one and cleared its
		// `queued_at`, and `enqueue` would then send it a second time in this tick.
		const sentFirst = new Set(first);
		const due = results.map((row) => row.did).filter((did) => !sentFirst.has(did));
		// A site whose account went away without the tick seeing it is not renewed; it goes.
		const away = await inactiveAccounts(index, [...first, ...due]);
		await takeDown([...away.keys()], (did) => `account ${away.get(did)}`);
		const send = async (dids: string[], max: number) =>
			capped(
				db,
				queue,
				dids.filter((did) => !away.has(did)),
				'timer',
				{ now, max, stale: TIMER_STALE_MS, cap: options.cap }
			);
		result.version = await send(first, timerMax);
		result.timer = result.version + (await send(due, timerMax - result.version));
		left -= result.timer;
	}

	result.capped = (await dailyLeft(db, now, options.cap)) === 0;
	await db.batch([
		setState(db, LAST_TICK, now),
		// The daily counters of the last week are enough.
		db
			.prepare("DELETE FROM render_state WHERE key LIKE 'enqueued:%' AND key < ?")
			.bind(dayKey(now - 7 * 86_400_000)),
		db
			.prepare("DELETE FROM render_state WHERE key LIKE 'save:%' AND key < ?")
			.bind(saveKey(now - 7 * 86_400_000))
	]);
	return result;
}

/** `render_site.status` of each of `dids` that has a row. */
async function siteRows(db: D1Database, dids: string[]): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	for (let i = 0; i < dids.length; i += IN_CHUNK) {
		const chunk = dids.slice(i, i + IN_CHUNK);
		const { results } = await db
			.prepare(`SELECT did, status FROM render_site WHERE did IN (${chunk.map(() => '?')})`)
			.bind(...chunk)
			.all<{ did: string; status: string }>();
		for (const row of results) out.set(row.did, row.status);
	}
	return out;
}

async function revive(db: D1Database, dids: string[]) {
	for (let i = 0; i < dids.length; i += IN_CHUNK) {
		const chunk = dids.slice(i, i + IN_CHUNK);
		await db
			.prepare(
				`UPDATE render_site SET status = 'ok', fail_count = 0, failing = NULL
				 WHERE status = 'gone' AND did IN (${chunk.map(() => '?')})`
			)
			.bind(...chunk)
			.run();
	}
}

/** The DIDs among `dids` with Blento or `page.atmo` records in the index (`siteDids`). */
export async function withSiteRecords(index: D1Database, dids: string[]): Promise<Set<string>> {
	const out = new Set<string>();
	for (let i = 0; i < dids.length; i += IN_CHUNK) {
		const chunk = dids.slice(i, i + IN_CHUNK);
		const list = chunk.map((_, j) => `?${j + 1}`).join(',');
		const sql = ['records_card', 'records_page', 'records_atmoSite']
			.map((table) => `SELECT did FROM ${table} WHERE did IN (${list})`)
			.join(' UNION ');
		try {
			const { results } = await index
				.prepare(sql)
				.bind(...chunk)
				.all<{ did: string }>();
			for (const row of results) out.add(row.did);
		} catch (error) {
			console.error('render triggers: site records', error);
		}
	}
	return out;
}

/**
 * Distinct DIDs of site records the index wrote after `since` (µs, Contrail's `indexed_at`) and
 * up to `until`, at most `max` of them. `cursor` is where the next tick starts: past every row
 * read when all fit, else before the first row whose DID did not fit (a DID seen twice is
 * de-duplicated by `queued_at`).
 */
export async function changedDids(
	index: D1Database,
	since: number,
	until: number,
	max: number,
	/** A tick's whole budget: only one batch larger than this is passed over. */
	budget = TICK_BUDGET
): Promise<{ dids: string[]; cursor: number; behind: boolean }> {
	if (max <= 0) return { dids: [], cursor: since, behind: true };
	let rows: { did: string; at: number }[];
	try {
		const collections = SITE_COLLECTIONS.map(() => '?').join(',');
		({ results: rows } = await index
			.prepare(
				`SELECT did, indexed_at AS at FROM record_versions
				 WHERE operation IN ('create', 'update', 'delete') AND indexed_at > ? AND indexed_at <= ?
				 AND collection IN (${collections}) ORDER BY indexed_at LIMIT ?`
			)
			.bind(since, until, ...SITE_COLLECTIONS, CHANGED_ROWS)
			.all<{ did: string; at: number }>());
	} catch (error) {
		console.error('render triggers: record_versions', error);
		return { dids: [], cursor: since, behind: false };
	}
	const dids = new Set<string>();
	const first = rows.length ? Number(rows[0].at) : 0;
	// Stop before `at`, so its rows are read again next tick (Contrail gives a whole flush one
	// `indexed_at`). Only when every row read so far has that time and could never fit in a tick
	// (more DIDs than the whole budget, or more rows than one read) is the rest of that batch
	// passed over and left to the timer: else the cursor would never move.
	const before = (at: number, stuck: boolean) => (at === first && stuck ? at : at - 1);
	for (const { did, at } of rows) {
		if (dids.has(did)) continue;
		if (dids.size >= max) {
			return { dids: [...dids], cursor: before(Number(at), max >= budget), behind: true };
		}
		dids.add(did);
	}
	const full = rows.length >= CHANGED_ROWS;
	return {
		dids: [...dids],
		cursor: full ? before(Number(rows[rows.length - 1].at), true) : until,
		behind: full
	};
}

/** The DIDs among `dids` whose account the index has as gone (`GONE_STATUSES`), with it. */
async function inactiveAccounts(index: D1Database, dids: string[]): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	for (let i = 0; i < dids.length; i += IN_CHUNK) {
		const chunk = dids.slice(i, i + IN_CHUNK);
		try {
			const { results } = await index
				.prepare(
					`SELECT did, status FROM account_state WHERE active = 0 AND status IN (${goneSql})
					 AND did IN (${chunk.map(() => '?')})`
				)
				.bind(...chunk)
				.all<{ did: string; status: string }>();
			for (const row of results) out.set(row.did, row.status);
		} catch (error) {
			console.error('render triggers: account_state', error);
		}
	}
	return out;
}

/** Every account the index has as gone (`GONE_STATUSES`): known DIDs only, few of them. */
async function inactiveAll(index: D1Database): Promise<Map<string, string>> {
	try {
		const { results } = await index
			.prepare(
				`SELECT did, status FROM account_state WHERE active = 0 AND status IN (${goneSql})
				 ORDER BY did LIMIT 20000`
			)
			.all<{ did: string; status: string }>();
		return new Map(results.map((row) => [row.did, row.status]));
	} catch (error) {
		console.error('render triggers: account_state', error);
		return new Map();
	}
}

/** Accounts whose state the index wrote after `since` (µs of the event). */
async function accountChanges(
	index: D1Database,
	since: number
): Promise<{ did: string; active: boolean; status: string | null }[]> {
	try {
		const { results } = await index
			.prepare(
				'SELECT did, active, status FROM account_state WHERE time_us > ? ORDER BY time_us LIMIT 2000'
			)
			.bind(since)
			.all<{ did: string; active: number; status: string | null }>();
		return results.map((row) => ({ did: row.did, active: !!row.active, status: row.status }));
	} catch (error) {
		console.error('render triggers: account_state', error);
		return [];
	}
}

// --- the save path (§6) ------------------------------------------------------------------------

/** Isolate-local: a save is many writes at once; the first one sends, the others are covered. */
const saving = new Map<string, number>();

/**
 * After a write of the signed-in account (`repo.remote.ts`, after `contrail.notify`): its site
 * renders `SAVE_DELAY_S` later, so the edit shows within seconds. Only an account the store
 * knows or the index has site records of; at most `SAVE_PER_DID` a day per account and
 * `SAVE_DAILY_CAP` in all. Runs in `waitUntil`, so the
 * write does not wait for it. Never throws.
 *
 * §6 renders inline before the save answers (8 s timeout); this is the simple version: a queued
 * render, which lands about `SAVE_DELAY_S` + one render later.
 */
export function enqueueSave(platform: App.Platform | undefined, did: string) {
	const now = Date.now();
	if ((saving.get(did) ?? 0) > now) return;
	if (saving.size >= 1000) saving.delete(saving.keys().next().value!);
	saving.set(did, now + SAVE_DELAY_S * 1000);
	const work = saveNow(platform, did, now);
	if (platform?.ctx?.waitUntil) platform.ctx.waitUntil(work);
	return work;
}

/** Tests only. */
export const resetSaves = () => saving.clear();

async function saveNow(platform: App.Platform | undefined, did: string, now: number) {
	const env = platform?.env;
	const db = env?.RENDER_DB;
	const queue = env?.RENDER_QUEUE as RenderQueue | undefined;
	if (!db || !queue || !env?.DB) return 0;
	try {
		await ensureRenderTables(db);
		if ((await inactiveAccounts(env.DB, [did])).has(did)) return 0;
		const status = (await siteRows(db, [did])).get(did);
		// Unknown to the store, or given up on: a site only with site records (a new start).
		if (status !== 'ok') {
			if (!(await withSiteRecords(env.DB, [did])).has(did)) return 0;
			if (status === 'gone') await revive(db, [did]);
		}
		// Saves have their own budget, per account and in all, apart from the cron's (F1).
		if (!(await takeOne(db, saveKey(now, did), SAVE_PER_DID))) return 0;
		if (!(await takeOne(db, saveKey(now), SAVE_DAILY_CAP))) {
			await giveBack(db, saveKey(now, did)).run();
			return 0;
		}
		const sent = await enqueue(db, queue, [did], 'save', {
			now,
			stale: SAVE_DELAY_S * 1000,
			delaySeconds: SAVE_DELAY_S
		});
		if (!sent) await db.batch([giveBack(db, saveKey(now, did)), giveBack(db, saveKey(now))]);
		return sent;
	} catch (error) {
		console.error('enqueue after save failed', error);
		return 0;
	}
}
