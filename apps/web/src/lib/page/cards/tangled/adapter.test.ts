import { describe, expect, it, vi } from 'vitest';
import { parseCard, readCard } from './adapter.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const profile = `https://tangled.org/${did}`;
const allowedOrigins = ['https://public.api.bsky.app', 'https://api.tangled.org'];

describe('Tangled paste', () => {
	it.each([
		['/nightjar', 'repo'],
		['/nightjar/issues/2', 'issue'],
		['/nightjar/pulls/3', 'pull'],
		['/nightjar/commit/abc1234', 'commit'],
		['/nightjar/blob/main/a.ts#L3-6', 'file']
	])('normalizes %s', (suffix, kind) => {
		expect(parseCard(`https://tangled.sh/@Rue.example${suffix}`)).toMatchObject({
			kind,
			url: `https://tangled.org/rue.example${suffix}`
		});
	});
	it('preserves snippet identity and disambiguates profile modes', () => {
		expect(parseCard('https://tangled.org/strings/rue.example/3laaa')).toMatchObject({
			kind: 'snippet',
			rkey: '3laaa'
		});
		expect(parseCard(`${profile}/?ignored`, 'activity')).toEqual({
			kind: 'activity',
			actor: did,
			url: profile
		});
		expect(parseCard(profile)?.kind).toBe('repos');
	});
	it.each([
		'https://user@tangled.org/rue.example',
		'https://tangled.org.example/rue.example',
		'https://tangled.org:8443/rue.example',
		'https://tangled.org/search',
		`${profile}/repo/commit/abc`,
		'javascript:alert(1)'
	])('rejects %s', (input) => expect(parseCard(input)).toBeNull());
});

describe('public reads with real Kit parsers and offline responses', () => {
	it('does not contact an unapproved origin', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		await expect(readCard(profile, 'repos', { fetch, allowedOrigins: [] })).rejects.toThrow();
		expect(fetch).not.toHaveBeenCalled();
	});
	it('keeps only public repos without inventing stats', async () => {
		const fetch: typeof globalThis.fetch = async (input, init) => {
			expect(init).toMatchObject({ credentials: 'omit', redirect: 'manual' });
			if (String(input).includes('getProfiles')) return Response.json({ profiles: [{ did }] });
			expect(JSON.parse(String(init?.body))).toMatchObject({
				xrpc: 'org.tangled.repo.listRepos',
				params: { subject: did, limit: 12 }
			});
			const items = ['public', 'private'].map((visibility) => ({
				uri: `at://did:web:${visibility}.example/org.tangled.repo.manifest/self`,
				value: { visibility, declaration: { owner: did, name: visibility } }
			}));
			return Response.json({ output: { items }, data: {} });
		};
		const data = await readCard(profile, 'repos', { fetch, allowedOrigins });
		expect(data?.value).toEqual([expect.objectContaining({ name: 'public' })]);
		if (data?.kind === 'repos') expect(data.value[0]).not.toHaveProperty('stars');
	});
	it('preserves truncated UTC months and hides unlisted profiles', async () => {
		const month = { start: '2026-01-01T00:00:00Z', commits: 4 };
		for (const visible of [true, false]) {
			const fetch: typeof globalThis.fetch = async (input) => {
				if (String(input).includes('getProfiles'))
					return Response.json({ profiles: visible ? [{ did }] : [] });
				expect(String(input)).toContain('months=12');
				return Response.json({ months: [month], truncated: true });
			};
			expect((await readCard(profile, 'activity', { fetch, allowedOrigins }))?.value).toMatchObject(
				{ months: visible ? [month] : [], truncated: visible }
			);
		}
	});
});
