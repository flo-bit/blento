/** `ctx.deps`: what each read depends on (planning/page-cache.md §2), and `nextDue` (§3). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	depRecorder,
	FRESHNESS,
	nextDue,
	resolveNode,
	resolveSource,
	type RecordedDep,
	type ResolveContext
} from '../src/index.ts';
import { json, replay, type Recorded } from './replay.ts';
import { OWNER, POST, scenarios, type Scenario, type ScenarioName } from './scenarios.ts';

function setup(name: ScenarioName, extra: Partial<ResolveContext> = {}) {
	const recorded: Recorded[] = JSON.parse(
		readFileSync(new URL(`./recordings/${name}.json`, import.meta.url), 'utf8')
	);
	const deps = depRecorder();
	const { fetch } = replay(recorded);
	const scenario: Scenario = scenarios[name];
	const ctx: ResolveContext = { ownerDid: OWNER, fetch, deps, ...scenario.ctx, ...extra };
	return { ctx, deps, scenario };
}

async function depsOf(name: ScenarioName, extra?: Partial<ResolveContext>) {
	const { ctx, deps, scenario } = setup(name, extra);
	if (scenario.node) await resolveNode(scenario.node as never, ctx);
	else await resolveSource(scenario.source as never, ctx);
	return deps.list();
}

const short = (list: RecordedDep[]) =>
	list.map(({ dep, status }) => {
		const parts = Object.values(dep).slice(1).join(' ');
		return `${dep.kind} ${parts}${status === 'ok' ? '' : ' !'}`;
	});

describe('recorded reads', () => {
	it('author feed: the actor’s posts and reposts', async () => {
		expect(short(await depsOf('authorFeed'))).toEqual([
			`records ${OWNER} app.bsky.feed.post`,
			`records ${OWNER} app.bsky.feed.repost`
		]);
	});

	it('a record by URI: the record and the identity of its repository', async () => {
		const [, , rkey] = POST.slice(5).split('/');
		expect(short(await depsOf('recordUri'))).toEqual([
			`records ${OWNER} #identity`,
			`records ${OWNER} app.bsky.feed.post ${rkey}`
		]);
	});

	it('a listing: the collection, once', async () => {
		expect(short(await depsOf('statuses'))).toEqual([
			`records ${OWNER} #identity`,
			`records ${OWNER} xyz.statusphere.status`
		]);
	});

	it('external services by origin and method', async () => {
		expect(short(await depsOf('githubProfile'))).toEqual([
			'external https://api.atmo.tools tools.atmo.api.getGithubProfile'
		]);
		expect(short(await depsOf('rssFeed'))).toEqual([
			'external https://api.atmo.tools tools.atmo.api.getRssFeed'
		]);
	});

	it('guestbook thread: the post and replies by others', async () => {
		const thread = (scenarios.replies.node.inputs[0].source as { params: { uri: unknown } }).params;
		expect(short(await depsOf('replies'))).toContain(
			`backlinks ${String(thread.uri)} app.bsky.feed.post:reply.parent.uri`
		);
	});

	it('own events with RSVPs by others, and a clock for upcoming lists', async () => {
		const events = short(await depsOf('authoredEvents'));
		expect(events).toContain(`records ${OWNER} community.lexicon.calendar.event`);
		expect(events.some((entry) => entry.startsWith('backlinks at://'))).toBe(true);
		const upcoming = await depsOf('upcomingEvents', { now: () => new Date('2025-01-01') });
		expect(upcoming.some(({ dep }) => dep.kind === 'clock')).toBe(true);
		// Past events kept for the browser to filter: still due when the next one is over.
		const kept = await depsOf('upcomingEvents', {
			now: () => new Date('2025-01-01'),
			keepPast: true
		});
		expect(kept.filter(({ dep }) => dep.kind === 'clock')).toEqual(
			upcoming.filter(({ dep }) => dep.kind === 'clock')
		);
	});

	it('handed-in records count as read', async () => {
		const uri = `at://${OWNER}/site.standard.publication/self`;
		const deps = depRecorder();
		await resolveSource(
			{ $type: 'page.atmo.content#recordRef', uri },
			{ ownerDid: OWNER, deps, known: { records: [{ uri, value: {} }] }, fetch: undefined }
		);
		expect(short(deps.list())).toEqual([`records ${OWNER} site.standard.publication self`]);
	});

	it('nothing without a recorder', async () => {
		const { ctx } = setup('authorFeed');
		await expect(
			resolveSource(scenarios.authorFeed.source as never, { ...ctx, deps: undefined })
		).resolves.toMatchObject({ status: 'ok' });
	});
});

describe('status', () => {
	const failing = (status: number) =>
		(async () => json({ error: 'Boom' }, status)) as unknown as typeof fetch;

	it('a server error or rate limit is unavailable; a missing record is ok', async () => {
		for (const [status, expected] of [
			[500, 'unavailable'],
			[429, 'unavailable'],
			[404, 'ok'],
			[400, 'ok']
		] as const) {
			const deps = depRecorder();
			await resolveSource(scenarios.githubProfile.source as never, {
				ownerDid: OWNER,
				deps,
				fetch: failing(status)
			});
			expect(deps.list().map((entry) => entry.status)).toEqual([expected]);
		}
	});

	it('one failed read of a dependency marks it unavailable', () => {
		const deps = depRecorder();
		const dep = { kind: 'records', did: OWNER, collection: 'a.b.c' } as const;
		deps.add(dep, 'ok');
		deps.add(dep, 'unavailable');
		deps.add(dep, 'ok');
		expect(deps.list()).toEqual([{ dep, status: 'unavailable' }]);
	});
});

describe('nextDue', () => {
	const now = Date.parse('2026-12-08T00:00:00Z');
	const at = (hours: number) => new Date(now + hours * 3600_000).toISOString();
	const due = (deps: RecordedDep[], failures?: number) =>
		nextDue(deps, { now, failures }).toISOString();
	const records = (collection: string) =>
		({ dep: { kind: 'records', did: OWNER, collection }, status: 'ok' }) as const;

	it('the earliest timer wins', () => {
		expect(due([])).toBe(at(24));
		expect(due([records('page.atmo.page')])).toBe(at(24));
		expect(due([records('page.atmo.page'), records('app.bsky.feed.post')])).toBe(at(6));
		expect(
			due([
				{
					dep: { kind: 'external', origin: 'x', method: 'tools.atmo.api.getRssFeed' },
					status: 'ok'
				}
			])
		).toBe(at(1));
	});

	it('a clock ahead counts, one behind does not', () => {
		expect(due([{ dep: { kind: 'clock', at: at(2) }, status: 'ok' }])).toBe(at(2));
		expect(
			due([
				{ dep: { kind: 'clock', at: at(-2) }, status: 'ok' },
				{ dep: { kind: 'clock', at: at(30) }, status: 'ok' }
			])
		).toBe(at(24));
		expect(due([{ dep: { kind: 'clock', at: at(0.5) }, status: 'ok' }])).toBe(at(0.5));
	});

	it('a failure is retried after 15 min · 2ⁿ, at most 6 h', () => {
		const failed = [{ ...records('page.atmo.page'), status: 'unavailable' as const }];
		expect(due(failed)).toBe(at(0.25));
		expect(due(failed, 2)).toBe(at(1));
		expect(due(failed, 10)).toBe(at(6));
	});

	it('the table can be overridden', () => {
		const freshness = { ...FRESHNESS, records: 3600 };
		expect(nextDue([records('a.b.c')], { now, freshness }).toISOString()).toBe(at(1));
	});
});
