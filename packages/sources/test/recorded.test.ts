/** Every source kind, replayed from recorded live responses. No network. */
import { readFileSync } from 'node:fs';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { isMethod, isRecord, resolveNode, resolveSource } from '../src/index.ts';
import type { Output, RecordEntry, RecordList, ResolveContext } from '../src/index.ts';
import { replay, type Recorded } from './replay.ts';
import {
	ARTICLE,
	ARTICLES,
	ITEM_PAGE,
	OWNER,
	POST,
	PUBLICATION,
	scenarios,
	type Scenario,
	type ScenarioName
} from './scenarios.ts';

const PDS = 'https://npmx.social';

function setup(name: ScenarioName, extra: Partial<ResolveContext> = {}) {
	const recorded: Recorded[] = JSON.parse(
		readFileSync(new URL(`./recordings/${name}.json`, import.meta.url), 'utf8')
	);
	const scenario: Scenario = scenarios[name];
	const { fetch, calls } = replay(recorded);
	const ctx: ResolveContext = { ownerDid: OWNER, fetch, ...scenario.ctx, ...extra };
	return { ctx, calls, recorded, scenario };
}

async function source(name: ScenarioName, extra?: Partial<ResolveContext>) {
	const { ctx, calls, recorded, scenario } = setup(name, extra);
	const result = await resolveSource(scenario.source, ctx);
	if (result.status === 'unavailable') throw new Error(JSON.stringify(result.diagnostics));
	return { result, calls, recorded, ctx };
}

async function node(name: ScenarioName, extra?: Partial<ResolveContext>) {
	const { ctx, calls, scenario } = setup(name, extra);
	return { ...(await resolveNode(scenario.node as never, ctx)), calls };
}

const rkeys = (list: unknown) => (list as RecordList).records.map((record) => record.rkey);

describe('#repoRecords', () => {
	it('follows cursors until the requested total', async () => {
		const { result, calls } = await source('statuses');
		expect(rkeys(result.data)).toEqual([
			'3n34xdzk262bp',
			'3n34us3ehpst3',
			'3n33nlm5v5cwg',
			'3mt3bpw36t2b7',
			'3msvhefh7fk63'
		]);
		// One DID document, then pages of 2, 2 and 1.
		expect(calls).toHaveLength(4);
		expect(calls.at(-1)).toContain('limit=1');
		expect(result).toMatchObject({
			status: 'ok',
			type: 'xyz.statusphere.status',
			endpoint: PDS,
			validated: false
		});
		expect(result.cursor).toBe('3msvhefh7fk63');
		const [first] = (result.data as RecordList).records;
		expect(first).toMatchObject({
			uri: `at://${OWNER}/xyz.statusphere.status/3n34xdzk262bp`,
			repo: OWNER,
			validation: 'unknown'
		});
	});

	it('keeps what it has when the page budget runs out', async () => {
		const { result } = await source('statuses', { budget: { pageSize: 2, maxPages: 2 } });
		expect(result.status).toBe('partial');
		expect(rkeys(result.data)).toHaveLength(4);
		expect(result.diagnostics[0].code).toBe('budgetExceeded');
	});

	it('keeps what it has when a later page fails', async () => {
		const { ctx, recorded, scenario } = setup('statuses');
		const { fetch } = replay(recorded.slice(0, 3));
		const result = await resolveSource(scenario.source, { ...ctx, fetch });
		expect(result.status).toBe('partial');
		expect(rkeys(result.data)).toHaveLength(4);
		expect(result.diagnostics[0]).toMatchObject({ code: 'network', endpoint: PDS });
	});

	it('reads oldest first with rkeyAsc', async () => {
		const { result, calls } = await source('statusesOldest');
		expect(calls[1]).toContain('reverse=true');
		const keys = rkeys(result.data);
		expect(keys).toHaveLength(2);
		expect(keys[0] < keys[1]).toBe(true);
	});
});

describe('#query against an #endpoint', () => {
	it('Bluesky AppView: author feed with #ownerDid replaced', async () => {
		const { ctx, scenario, calls } = setup('authorFeed');
		const result = await resolveSource(scenario.source, ctx);
		expect(calls).toEqual([
			`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(OWNER)}&filter=posts_no_replies&limit=3`
		]);
		if (!isMethod(result, 'app.bsky.feed.getAuthorFeed')) throw new Error('not a feed');
		expectTypeOf(result.data).toEqualTypeOf<Output<'app.bsky.feed.getAuthorFeed'>>();
		expect(result.data.feed).toHaveLength(3);
		expect(result.data.feed[0].post.author.did).toBe(OWNER);
		expect(result.data.feed[0].post.likeCount).toBeTypeOf('number');
		expect(result).toMatchObject({
			validated: true,
			endpoint: 'https://public.api.bsky.app',
			cached: false
		});
	});

	it('infers the output type from a typed source', async () => {
		const { ctx } = setup('githubProfile');
		const result = await resolveSource(scenarios.githubProfile.source, ctx);
		if (result.status === 'unavailable') throw new Error('unavailable');
		expectTypeOf(result.data).toEqualTypeOf<Output<'tools.atmo.api.getGithubProfile'>>();
		expect(result.data.login).toBe('flo-bit');
		expect(result.data.weeks.length).toBeGreaterThan(50);
		expect(result.endpoint).toBe('https://api.atmo.tools');
	});

	it('continues a list with the cursor of the first page', async () => {
		const { ctx, scenario } = setup('feedPages');
		const first = await resolveSource(scenario.source, ctx);
		if (!isMethod(first, 'app.bsky.feed.getAuthorFeed')) throw new Error('not a feed');
		const second = await resolveSource(scenario.source, ctx, {
			cursor: first.cursor,
			endpoint: first.endpoint
		});
		if (!isMethod(second, 'app.bsky.feed.getAuthorFeed')) throw new Error('not a feed');
		const uris = [...first.data.feed, ...second.data.feed].map((entry) => entry.post.uri);
		expect(new Set(uris).size).toBe(4);
	});

	it.each([
		['githubContributors', 'tools.atmo.api.getGithubContributors', 'contributors'],
		['recentListens', 'tools.atmo.api.getListenbrainzRecentListens', 'listens'],
		['rssFeed', 'tools.atmo.api.getRssFeed', 'items'],
		['authoredEvents', 'rsvp.atmo.event.listAuthored', 'records']
	] as const)('%s validates as %s', async (name, method, list) => {
		const { result } = await source(name);
		expect(result).toMatchObject({ status: 'ok', type: method, validated: true });
		expect((result.data as Record<string, unknown[]>)[list].length).toBeGreaterThan(0);
	});

	it('an empty answer is a success', async () => {
		const { result } = await source('nowPlaying');
		expect(isMethod(result, 'tools.atmo.api.getListenbrainzNowPlaying')).toBe(true);
		expect(result.data).toEqual({});
	});

	it('RSVP events keep their hydrated counts and previews', async () => {
		const { result } = await source('authoredEvents');
		if (!isMethod(result, 'rsvp.atmo.event.listAuthored')) throw new Error('not events');
		const [event] = result.data.records;
		expect(event.rsvpsGoingCount).toBeTypeOf('number');
		expect(event.rsvps?.going?.length).toBeGreaterThan(0);
		expect(result.data.profiles?.length).toBeGreaterThan(0);
	});

	it('an unknown method returns unvalidated data', async () => {
		const { result } = await source('unknownMethod');
		expect(result).toMatchObject({
			status: 'ok',
			type: 'app.bsky.graph.getFollows',
			validated: false
		});
		expect(isMethod(result, 'app.bsky.feed.getAuthorFeed')).toBe(false);
		expect((result.data as { follows: unknown[] }).follows).toHaveLength(2);
		expect(result.cursor).toBeTypeOf('string');
	});
});

describe('#query against #didService and #pds', () => {
	it('finds the service in the DID document', async () => {
		const { result, calls } = await source('didService');
		expect(calls[0]).toBe('https://api.bsky.app/.well-known/did.json');
		expect(result.endpoint).toBe('https://api.bsky.app');
		if (!isMethod(result, 'app.bsky.actor.getProfile')) throw new Error('not a profile');
		expect(result.data.did).toBe(OWNER);
	});

	it('#didService obeys allowedOrigins', async () => {
		const { ctx, scenario } = setup('didService', { allowedOrigins: ['https://example.com'] });
		const result = await resolveSource(scenario.source, ctx);
		expect(result.diagnostics[0].code).toBe('denied');
	});

	it("asks the owner's PDS", async () => {
		const { result, calls } = await source('describeRepo');
		expect(calls[0]).toBe(`https://plc.directory/${OWNER}`);
		expect(result.endpoint).toBe(PDS);
		if (!isMethod(result, 'com.atproto.repo.describeRepo')) throw new Error('not a repo');
		expect(result.data.collections).toContain('app.bsky.feed.post');
	});
});

describe('#recordRef', () => {
	it('a stored URI', async () => {
		const { result } = await source('recordUri');
		const record = result.data as RecordEntry;
		expect(record.uri).toBe(POST);
		if (!isRecord(record, 'app.bsky.feed.post')) throw new Error('not a post');
		expectTypeOf(record.value.text).toBeString();
		expect(record.value.createdAt).toBeTypeOf('string');
		expect(result).toMatchObject({ type: 'app.bsky.feed.post', validated: true });
	});

	it('#routeRecord: the record named by the route, checked against the filter', async () => {
		const { result } = await source('routeRecord');
		const record = result.data as RecordEntry;
		expect(record.rkey).toBe(ARTICLE);
		if (!isRecord(record, 'site.standard.document')) throw new Error('not a document');
		expect(record.value.site).toBe(ARTICLES);
	});

	it('#routeRecord: a document of another publication is not found', async () => {
		const { ctx, scenario } = setup('routeRecord');
		const content = structuredClone(scenario.source) as any;
		content.context.filter.publication = PUBLICATION;
		const result = await resolveSource(content, ctx);
		expect(result).toMatchObject({ status: 'unavailable', diagnostics: [{ code: 'notFound' }] });
	});

	it('#routeRecord: unknown filter types and missing parameters are not found', async () => {
		const { ctx, scenario, calls } = setup('routeRecord');
		const content = structuredClone(scenario.source) as any;
		content.context.filter = { $type: 'com.example#filter' };
		expect((await resolveSource(content, ctx)).diagnostics[0].code).toBe('notFound');
		const before = calls.length;
		const result = await resolveSource(scenario.source, { ...ctx, routeParams: {} });
		expect(result.diagnostics[0].code).toBe('notFound');
		expect(calls).toHaveLength(before);
	});

	it('#latestRecord: the highest record key', async () => {
		const { result, calls } = await source('latestRecord');
		expect(calls[1]).toContain('limit=1');
		expect((result.data as RecordEntry).rkey).toBe('3n34xdzk262bp');
	});

	it('a context value inside query parameters is replaced by the record URI', async () => {
		const { result, calls } = await source('latestThread');
		expect(calls[2]).toContain(
			encodeURIComponent(`at://${OWNER}/app.bsky.feed.post/3n3xglf47w2pv`)
		);
		expect(isMethod(result, 'app.bsky.feed.getPostThread')).toBe(true);
	});
});

describe('bindings', () => {
	it('#documents: one publication, newest first, counted after the filter', async () => {
		const { generated, inputs, calls } = await node('documents');
		// Four documents were wanted and only two of the first four are of this publication, so
		// a second page is read. The input is not read a second time without the filter.
		expect(calls).toHaveLength(3);
		expect(inputs.main.status).toBe('ok');
		expect((inputs.main.data as RecordList).records).toHaveLength(4);
		expect(generated).toMatchObject({ status: 'ok', type: 'site.standard.document' });
		expect(generated!.items).toHaveLength(3);
		const dates = generated!.items.map((item) => {
			if (item.kind !== 'record' || !isRecord(item.record, 'site.standard.document')) {
				throw new Error('not a document');
			}
			expect(item.record.value.site).toBe(PUBLICATION);
			expect(item.itemPage).toEqual({ page: ITEM_PAGE, rkey: item.record.rkey });
			return item.record.value.publishedAt;
		});
		expect(dates).toEqual([...dates].sort().reverse());
	});

	it('#records: records in source order, with the view hint', async () => {
		const { generated } = await node('recordList');
		expect(generated).toMatchObject({
			status: 'ok',
			view: 'compact',
			type: 'fm.teal.alpha.feed.play'
		});
		expect(generated!.items).toHaveLength(3);
		expect(generated!.items[0]).not.toHaveProperty('itemPage');
	});

	it('#records with view upcoming: events not yet over, soonest first', async () => {
		const at = (iso: string) => ({ now: () => new Date(iso) });
		const names = async (iso: string) =>
			(await node('upcomingEvents', at(iso))).generated!.items.map(
				(item) => (item.kind === 'record' && (item.record.value as { name: string }).name) || ''
			);
		expect(await names('2026-11-10T00:00:00Z')).toEqual([
			'test once more',
			'test',
			'testing things',
			'Test event'
		]);
		// An event that has started but not ended still counts.
		expect(await names('2026-11-27T19:00:00Z')).toEqual(['Test event']);
		expect(await names('2026-12-06T00:00:00Z')).toEqual([]);
	});

	it('#records with view upcoming and keepPast: the same list whatever the time', async () => {
		const names = async (iso: string) =>
			(
				await node('upcomingEvents', { now: () => new Date(iso), keepPast: true })
			).generated!.items.map(
				(item) => (item.kind === 'record' && (item.record.value as { name: string }).name) || ''
			);
		const early = await names('2026-11-10T00:00:00Z');
		expect(early).toEqual(await names('2026-12-06T00:00:00Z'));
		// Soonest first; the four that were upcoming on 10 November are the last four.
		expect(early.slice(-4)).toEqual(['test once more', 'test', 'testing things', 'Test event']);
	});

	it('#records with view upcoming and keepPast: no maxItems cut, the nearest events stay', async () => {
		const { ctx, scenario } = setup('upcomingEvents', { keepPast: true });
		const node = structuredClone(scenario.node) as {
			generatedChildren: { maxItems?: number };
		};
		node.generatedChildren.maxItems = 2;
		const { generated } = await resolveNode(node as never, ctx);
		const names = generated!.items.map(
			(item) => (item.kind === 'record' && (item.record.value as { name: string }).name) || ''
		);
		// All of them: a cut made before the time is known could drop the next ones.
		expect(names.length).toBeGreaterThan(2);
		expect(names.slice(-4)).toEqual(['test once more', 'test', 'testing things', 'Test event']);
	});

	it('#records with view upcoming: RSVPs carry their event', async () => {
		const { generated } = await node('upcomingRsvps', {
			now: () => new Date('2026-12-06T00:00:00Z')
		});
		expect(generated!.status).toBe('ok');
		const starts = generated!.items.map((item) => {
			if (item.kind !== 'record' || !isRecord(item.subject, 'community.lexicon.calendar.event')) {
				throw new Error('no event');
			}
			expect(isRecord(item.record, 'community.lexicon.calendar.rsvp')).toBe(true);
			return item.subject.value.startsAt;
		});
		// Four RSVPs, one of them for an event in February 2026.
		expect(starts).toEqual([
			'2026-12-15T18:00:00.000Z',
			'2027-01-03T19:33:00.000Z',
			'2027-12-01T00:01:00.000Z'
		]);
	});

	it('#items: the array at a dotted path', async () => {
		const { generated, inputs } = await node('replies');
		expect(generated).toMatchObject({
			status: 'ok',
			view: 'post',
			type: 'app.bsky.feed.getPostThread',
			validated: true
		});
		expect(generated!.items.length).toBeGreaterThan(0);
		const [first] = generated!.items;
		expect(first.kind === 'item' && (first.value as any).post.record.reply.parent.uri).toBe(POST);
		expect(isMethod(inputs.main, 'app.bsky.feed.getPostThread')).toBe(true);
	});

	it('#items: array parameters and maxItems', async () => {
		const { ctx, scenario, calls } = setup('profiles');
		const all = await resolveNode(scenario.node as never, ctx);
		expect(calls[0].match(/actors=/g)).toHaveLength(2);
		expect(all.generated!.items).toHaveLength(2);
		const capped = structuredClone(scenario.node) as any;
		capped.generatedChildren.maxItems = 1;
		expect((await resolveNode(capped, ctx)).generated!.items).toHaveLength(1);
		// The same request, asked twice through one context, is read once.
		expect(calls).toHaveLength(1);
	});

	it('#items: a path that is not an array', async () => {
		const { ctx, scenario } = setup('profiles');
		const wrong = structuredClone(scenario.node) as any;
		wrong.generatedChildren.binding.path = 'profiles.0.handle';
		const { generated } = await resolveNode(wrong, ctx);
		expect(generated).toMatchObject({ status: 'unavailable', items: [] });
		expect(generated!.diagnostics[0].code).toBe('invalidResponse');
	});

	it('an unknown binding generates nothing; the input still resolves', async () => {
		const { ctx, scenario } = setup('profiles');
		const unknown = structuredClone(scenario.node) as any;
		unknown.generatedChildren.binding = { $type: 'com.example.binding#table' };
		const { generated, inputs } = await resolveNode(unknown, ctx);
		expect(generated!.diagnostics[0].code).toBe('unsupported');
		expect(inputs.main.status).toBe('ok');
	});

	it('content#view: the input by name, with its freshness', async () => {
		const { inputs, generated, record } = await node('view');
		expect(generated).toBeUndefined();
		expect(record).toBeUndefined();
		if (!isMethod(inputs.github, 'tools.atmo.api.getGithubProfile')) throw new Error('no profile');
		expect(inputs.github.data.totalContributions).toBeGreaterThan(0);
	});
});
