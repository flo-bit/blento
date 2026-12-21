import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import type { DatabaseSync } from 'node:sqlite';
import type { D1Database } from '@cloudflare/workers-types';
import { sqliteD1 } from '../../test/d1';

const env = vi.hoisted(() => ({
	PUBLIC_SUBDOMAINS: 'true',
	PUBLIC_SUBDOMAIN_ROOT: 'atmo.page',
	PUBLIC_HANDLE: 'blento.app',
	PUBLIC_DOMAIN: 'https://atmo.page'
}));
vi.mock('$app/env/public', () => env);
const { resolveHandle } = vi.hoisted(() => ({ resolveHandle: vi.fn() }));
vi.mock('#lib/atproto/index.ts', () => ({ resolveHandle }));
vi.mock('../atproto', () => ({ resolveHandle }));
vi.mock('../atproto/did-documents', () => ({ getDidDocument: vi.fn(), claimedHandle: vi.fn() }));
vi.mock('../helpers/moderation', () => ({ isDidBlocked: (did: string) => did === 'did:plc:bad' }));

let db: D1Database;
let sqlite: DatabaseSync;
beforeEach(() => {
	vi.resetModules();
	env.PUBLIC_SUBDOMAINS = 'true';
	({ db, sqlite } = sqliteD1(new URL('../../../migrations/subdomains/', import.meta.url)));
	sqlite.exec(`INSERT INTO subdomains VALUES ('one', 'did:plc:one', 0), ('two', 'did:plc:two', 0),
		('bad', 'did:plc:bad', 0)`);
});

const platform = () =>
	({
		env: { SUBDOMAINS_DB: db, CUSTOM_DOMAINS: { get: async () => 'did:plc:custom' } }
	}) as unknown as App.Platform;
const req = (url: string, headers: HeadersInit = {}) =>
	new Request(url, { headers: { accept: 'text/html', ...headers } });

describe('subdomain hosts', () => {
	it('parses one level of valid names under the configured root only', async () => {
		const { subdomainOfHost, isUnderSubdomainRoot } = await import('./host');
		expect(subdomainOfHost('flo-bit.atmo.page')).toBe('flo-bit');
		expect(subdomainOfHost('FLO-BIT.atmo.page.')).toBe('flo-bit');
		expect(subdomainOfHost('a.b.atmo.page')).toBeUndefined();
		expect(subdomainOfHost('www.atmo.page')).toBeUndefined();
		expect(subdomainOfHost('atmo.page')).toBeUndefined();
		expect(subdomainOfHost('flo-bit.blento.app')).toBeUndefined();
		expect(subdomainOfHost('evilatmo.page')).toBeUndefined();
		expect(isUnderSubdomainRoot('atmo.page')).toBe(false);
		expect(isUnderSubdomainRoot('one.atmo.page.')).toBe(true);
		env.PUBLIC_SUBDOMAINS = '';
		expect(subdomainOfHost('flo-bit.atmo.page')).toBeUndefined();
		expect(isUnderSubdomainRoot('flo-bit.atmo.page')).toBe(false);
	});

	it('resolves each subdomain to its own DID and ignores a forged X-Custom-Domain', async () => {
		const { getActor } = await import('../helpers/actor');
		const p = platform();
		expect(await getActor({ request: req('https://one.atmo.page/'), platform: p })).toBe(
			'did:plc:one'
		);
		expect(await getActor({ request: req('https://two.atmo.page/'), platform: p })).toBe(
			'did:plc:two'
		);
		expect(await getActor({ request: req('https://one.atmo.page./'), platform: p })).toBe(
			'did:plc:one'
		);
		const forged = req('https://one.atmo.page/', { 'X-Custom-Domain': 'custom.example' });
		expect(await getActor({ request: forged, platform: p })).toBe('did:plc:one');
		// Unclaimed, invalid or nested names serve nothing (no fallback to the canonical site).
		for (const host of ['nobody', 'www', 'a.b']) {
			expect(
				await getActor({ request: req(`https://${host}.atmo.page/`), platform: p })
			).toBeUndefined();
		}
		// /<actor> paths are not served on a subdomain.
		expect(
			await getActor({
				request: req('https://one.atmo.page/two.example'),
				paramActor: 'did:plc:two',
				platform: p
			})
		).toBeUndefined();
		// Blocked DIDs get no page, even with a claimed name.
		expect(await getActor({ request: req('https://bad.atmo.page/'), platform: p })).toBeUndefined();
		expect(resolveHandle).not.toHaveBeenCalled();
	});

	it('a revoked name stops resolving once this isolate forgets it', async () => {
		const { getActor } = await import('../helpers/actor');
		const { forgetSubdomain } = await import('./resolve');
		const { revokeSubdomain } = await import('./store');
		const request = req('https://one.atmo.page/');
		expect(await getActor({ request, platform: platform() })).toBe('did:plc:one');
		await revokeSubdomain(db, 'one');
		forgetSubdomain('did:plc:one', 'one');
		expect(await getActor({ request, platform: platform() })).toBeUndefined();
	});

	it('keeps the public page cache separate per subdomain and from forged headers', async () => {
		const { pageCacheKey } = await import('../helpers/public-page-cache');
		const key = (url: string, headers: HeadersInit = {}) => {
			const request = req(url, headers);
			return pageCacheKey({
				request,
				url: new URL(request.url),
				route: { id: '/[[actor=actor]]/(pages)' },
				locals: { did: null },
				isDataRequest: false,
				isSubRequest: false
			} as unknown as RequestEvent)!.url;
		};
		const one = key('https://one.atmo.page/');
		expect(one).not.toBe(key('https://two.atmo.page/'));
		expect(one).not.toBe(key('https://atmo.page/'));
		expect(new URL(one).searchParams.get('domain')).toBe('one.atmo.page');
		expect(new URL(key('https://one.atmo.page./')).searchParams.get('domain')).toBe(
			'one.atmo.page'
		);
		// A header cannot move a subdomain request into another site's cache entry.
		expect(key('https://one.atmo.page/', { 'X-Custom-Domain': 'two.atmo.page' })).toBe(one);
	});

	it('keeps deep paths when a custom domain is pending or the old subdomain is gone', async () => {
		const { publishedAddress } = await import('./canonical');
		const options = {
			platform: platform(),
			handle: 'one.test',
			did: 'did:plc:one',
			publicationUrl: 'https://pending.example'
		};
		expect((await publishedAddress(options, '/blog/post')).page).toBe(
			'https://one.atmo.page/blog/post'
		);
		expect(
			(
				await publishedAddress(
					{ ...options, did: 'did:plc:none', publicationUrl: 'https://old.atmo.page' },
					'/blog/post'
				)
			).page
		).toBe('https://atmo.page/p/one.test/blog/post');
		expect(
			(
				await publishedAddress(
					{ ...options, did: 'did:plc:custom', publicationUrl: 'https://pending.example/path' },
					'/'
				)
			).page
		).toBe('https://atmo.page/p/one.test');
	});

	it('canonical URL: bound custom domain, then subdomain, then the handle path', async () => {
		const { canonicalSiteUrl } = await import('./canonical');
		const p = platform();
		const base = { platform: p, handle: 'one.test' };
		expect(
			await canonicalSiteUrl({
				...base,
				did: 'did:plc:custom',
				publicationUrl: 'https://custom.example'
			})
		).toBe('https://custom.example/');
		expect(
			await canonicalSiteUrl({ ...base, did: 'did:plc:one', publicationUrl: 'https://x.example' })
		).toBe('https://one.atmo.page/');
		expect(
			await canonicalSiteUrl({ ...base, did: 'did:plc:none', publicationUrl: undefined })
		).toBe('https://atmo.page/one.test');
	});
});
