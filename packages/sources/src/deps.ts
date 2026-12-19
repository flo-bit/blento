/**
 * What a render read, so a stored copy of the page knows when it is out of date
 * (planning/page-cache.md §2, §3). One recorder per render: the resolver adds to it (`ctx.deps`),
 * and the application passes the same object to its own reads.
 *
 * - `records`: records of one repository and collection, or one record. Changes arrive as
 *   commits (Jetstream, the index). `#identity` is a pseudo-collection for a DID's handle and
 *   PDS (`#identity`/`#account` events).
 * - `backlinks`: records by other accounts that point at `subject` through `source`
 *   (`<collection>:<path>`, Constellation's notation). Only a probe sees those.
 * - `external`: anything outside atproto. Only a timer refreshes it.
 * - `clock`: the output changes at that time.
 */
import type { DiagnosticCode } from './types.ts';

export type Dep =
	| { kind: 'records'; did: string; collection: string; rkey?: string }
	| { kind: 'backlinks'; subject: string; source: string }
	| { kind: 'external'; origin: string; method: string }
	| { kind: 'clock'; at: string };

/**
 * `ok`: the read answered (a record that does not exist included). `unavailable`: it could not be
 * read now (network, rate limit, 5xx, budget); a new render with this status must not replace
 * a copy for which the same read was `ok` (§9).
 */
export type DepStatus = 'ok' | 'unavailable';

export interface DepRecorder {
	add(dep: Dep, status: DepStatus): void;
}

export interface RecordedDep {
	dep: Dep;
	status: DepStatus;
}

/** Pseudo-collection for a DID's handle and PDS. */
export const IDENTITY = '#identity';

/** A stable key for a dependency: equal dependencies, equal keys. */
export function depKey(dep: Dep): string {
	switch (dep.kind) {
		case 'records':
			return `r ${dep.did} ${dep.collection} ${dep.rkey ?? ''}`;
		case 'backlinks':
			return `b ${dep.subject} ${dep.source}`;
		case 'external':
			return `e ${dep.origin} ${dep.method}`;
		case 'clock':
			return `c ${dep.at}`;
	}
}

/**
 * A recorder that keeps each dependency once. A dependency read twice keeps the worse status:
 * one failed read is enough to make the render incomplete.
 */
export function depRecorder(): DepRecorder & { list(): RecordedDep[] } {
	const seen = new Map<string, RecordedDep>();
	return {
		add(dep, status) {
			const key = depKey(dep);
			const found = seen.get(key);
			if (!found) seen.set(key, { dep, status });
			else if (status === 'unavailable') found.status = 'unavailable';
		},
		/** Sorted by key, so the same reads give the same list in any order. */
		list: () =>
			[...seen.entries()]
				.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
				.map(([, entry]) => ({ ...entry }))
	};
}

/**
 * The diagnostics that mean "try again later" rather than "this is the answer". A record that
 * does not exist or a refused request are answers: the next render gets the same. (A list cut at
 * its page budget is an answer too; `listRecords` records that one as `ok` itself.)
 */
const TRANSIENT = new Set<DiagnosticCode>([
	'network',
	'rateLimited',
	'invalidResponse',
	// The render's request budget ran out: another render may get further.
	'budgetExceeded',
	'aborted'
]);

export const isTransient = (code: DiagnosticCode) => TRANSIENT.has(code);

/** `unavailable` when any of the diagnostics is transient. */
export const statusOf = (diagnostics: readonly { code: DiagnosticCode }[] = []): DepStatus =>
	diagnostics.some((entry) => isTransient(entry.code)) ? 'unavailable' : 'ok';

// --- freshness ---------------------------------------------------------------------------------

/**
 * How long, in seconds, a page that read a dependency stays good without an event saying it
 * changed (§3). The timer is the safety net for dependencies that have a trigger (records), and
 * the only trigger for the others. An application can override any of it.
 *
 * This is not the source cache's `maxAge`: a stored `freshness.maxAge` still bounds the cache,
 * but scheduling ignores it.
 */
export interface Freshness {
	/** `records` of the owner or of other accounts. */
	records: number;
	/** Per collection, for records that change often or carry counts. */
	collections: Readonly<Record<string, number>>;
	/** `backlinks` without a probe. */
	backlinks: number;
	/** `external`, unless `methods` names the method. */
	external: number;
	methods: Readonly<Record<string, number>>;
	/** A failed dependency: tried again after `retry · 2ⁿ` seconds, at most `retryMax`. */
	retry: number;
	retryMax: number;
}

const HOUR = 3600;

export const FRESHNESS: Freshness = {
	records: 24 * HOUR,
	collections: {
		// Posts through the AppView carry like and reply counts.
		'app.bsky.feed.post': 6 * HOUR,
		'app.bsky.feed.repost': 6 * HOUR,
		// Many records a day.
		'fm.teal.feed.play': 3 * HOUR,
		'fm.teal.alpha.feed.play': 3 * HOUR,
		'app.rocksky.scrobble': 3 * HOUR
	},
	backlinks: HOUR,
	external: 6 * HOUR,
	methods: {
		'tools.atmo.api.getGithubProfile': 6 * HOUR,
		'tools.atmo.api.getGithubContributors': 6 * HOUR,
		'tools.atmo.api.getRssFeed': HOUR,
		'tools.atmo.api.getListenbrainzRecentListens': 3 * HOUR
	},
	retry: 15 * 60,
	retryMax: 6 * HOUR
};

/** Seconds until `dep` is due again, or undefined for a clock (it names its own time). */
export function maxAgeOf(dep: Dep, freshness: Freshness = FRESHNESS): number | undefined {
	switch (dep.kind) {
		case 'records':
			return freshness.collections[dep.collection] ?? freshness.records;
		case 'backlinks':
			return freshness.backlinks;
		case 'external':
			return freshness.methods[dep.method] ?? freshness.external;
		case 'clock':
			return undefined;
	}
}

/**
 * When a page with these dependencies is due for a new render: the earliest timer, the earliest
 * clock still ahead, and for a failed dependency the retry delay (`failures` earlier failures in a
 * row, §9). A page without dependencies is due after `freshness.records`.
 */
export function nextDue(
	deps: readonly RecordedDep[],
	options: { now: Date | number; freshness?: Freshness; failures?: number }
): Date {
	const freshness = options.freshness ?? FRESHNESS;
	const now = typeof options.now === 'number' ? options.now : options.now.getTime();
	let due = now + freshness.records * 1000;
	for (const { dep, status } of deps) {
		if (status === 'unavailable') {
			const delay = Math.min(
				freshness.retryMax,
				freshness.retry * 2 ** Math.max(0, options.failures ?? 0)
			);
			due = Math.min(due, now + delay * 1000);
			continue;
		}
		if (dep.kind === 'clock') {
			const at = Date.parse(dep.at);
			if (at > now) due = Math.min(due, at);
			continue;
		}
		due = Math.min(due, now + (maxAgeOf(dep, freshness) ?? freshness.records) * 1000);
	}
	return new Date(due);
}
