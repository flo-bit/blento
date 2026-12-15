import { describe, expect, it } from 'vitest';
import type { TangledActivityMonth, TangledActivityItem } from '@atmo-dev/kit/tangled-data';
import { ticketWeeks } from './days.ts';
import { readCard } from './adapter.ts';

const asOf = '2026-03-03T12:00:00Z';
function month(start: string): TangledActivityMonth {
	return {
		start,
		commits: 999,
		commitRepoCount: 10,
		commitRepos: [],
		repos: [],
		issues: [],
		pulls: []
	};
}
function ticket(createdAt: string): TangledActivityItem {
	return {
		createdAt,
		uri: 'at://did:web:repo.example/org.tangled.track.ticket/1',
		number: 1,
		title: 'Example',
		state: 'open',
		comments: 0,
		url: 'https://tangled.org/rue.example/a/issues/1',
		repo: {
			name: 'a',
			owner: { did: 'did:web:rue.example' },
			url: 'https://tangled.org/rue.example/a'
		}
	};
}

describe('Tangled public ticket days', () => {
	it('uses Kit timestamps in UTC, not the monthly commit count, with no extra reads', async () => {
		const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
		const repo = { name: 'nightjar', ownerDid: did, ownerHandle: 'rue.example' };
		const issue = { ...ticket('2026-02-28T22:30:00-03:00'), repo };
		const pull = {
			...issue,
			uri: 'at://did:web:repo.example/org.tangled.track.ticket/2',
			createdAt: '2026-03-01T04:30:00Z'
		};
		const calls: string[] = [];
		const fetch: typeof globalThis.fetch = async (input) => {
			const path = new URL(String(input)).pathname;
			calls.push(path);
			if (path.endsWith('getProfiles')) return Response.json({ profiles: [{ did }] });
			return Response.json({
				truncated: false,
				months: [{ ...month('2026-03-01T00:00:00Z'), issues: [issue, issue], pulls: [pull] }]
			});
		};
		const data = await readCard(`https://tangled.org/${did}`, 'activity', {
			fetch,
			allowedOrigins: ['https://api.tangled.org', 'https://public.api.bsky.app'],
			now: () => new Date(asOf)
		});
		expect(calls.sort()).toEqual([
			'/xrpc/app.bsky.actor.getProfiles',
			'/xrpc/org.tangled.actor.getProfileActivity'
		]);
		if (data?.kind !== 'activity' || !data.asOf) throw new Error('Missing activity snapshot');
		const result = ticketWeeks(data.value, data.asOf);
		expect(result?.partial).toBe(false);
		expect(result?.weeks.flat().map((d) => [d.day, d.row, d.count])).toEqual([
			['2026-03-01', 1, 2],
			['2026-03-02', 2, 0],
			['2026-03-03', 3, 0]
		]);
	});
	it('does not fill missing months or future days with zeros', () => {
		const result = ticketWeeks(
			{ months: [month('2026-03-01T00:00:00Z'), month('2026-01-01T00:00:00Z')], truncated: false },
			asOf
		);
		expect(result?.partial).toBe(true);
		expect(result?.weeks[0][0]).toMatchObject({ row: 5, count: 0 });
		expect(result?.weeks.slice(1, -1).every((w) => w.length === 7)).toBe(true);
		expect(result?.weeks.flat().filter((d) => d.count === null)).toHaveLength(28);
		expect(result?.weeks.at(-1)?.at(-1)?.day).toBe('2026-03-03');
	});
	it.each([true, false])(
		'keeps lower bounds and marks unobserved days unknown on truncation or bad dates (%s)',
		(truncated) => {
			const m = month('2026-03-01T00:00:00Z');
			m.pulls = [ticket('2026-03-02T00:01:00Z')];
			if (!truncated) m.issues = [ticket('invalid')];
			const result = ticketWeeks({ months: [m], truncated }, asOf);
			expect(result?.partial).toBe(true);
			expect(result?.weeks.flat().map((d) => d.count)).toEqual([null, 1, null]);
		}
	);
	it('does not render a misleading empty chart for a missing profile or snapshot', () => {
		expect(ticketWeeks({ months: [], truncated: false }, asOf)).toBeNull();
		expect(
			ticketWeeks({ months: [month('2026-03-01T00:00:00Z')], truncated: false }, '')
		).toBeNull();
	});
});
