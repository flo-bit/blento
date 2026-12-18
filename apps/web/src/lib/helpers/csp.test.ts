import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ThemeScript from '#lib/website/view/ThemeScript.svelte';
import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
import SystemMode from '#lib/components/ui/SystemMode.svelte';
import {
	EARLY_CLICK_SCRIPT,
	MODE_SCRIPT,
	SYSTEM_MODE_SCRIPT,
	THEME_SCRIPT,
	pageCsp,
	policyFor,
	reportOnlyDirectives,
	withStyleHashes
} from './csp';
import { parseCspReports, readReportBody, ReportLimiter } from './csp-report';
import { kitInlineScriptHashes, kitInlineScripts } from '@atmo-dev/kit/csp';

const inlineScripts = (html: string) =>
	[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

describe('report-only policy', () => {
	it('restricts scripts, frames, plugins and base', () => {
		const d = reportOnlyDirectives(['sha256-x']);
		expect(d['script-src']).not.toContain('unsafe-inline');
		expect(d['script-src']).toContain('sha256-x');
		expect(d['frame-src']).toContain('https://www.youtube.com');
		expect(d['frame-src']).not.toContain('https:');
		expect(d['object-src']).toEqual(['none']);
		expect(d['base-uri']).toEqual(['self']);
		expect(d['report-uri']).toEqual(['/api/csp-report']);
	});

	it('theme script body is constant, so its hash covers every page', () => {
		const tokens = { 'radius-card': '2rem"></script><script>alert(1)</script>' };
		const { head } = render(ThemeScript, {
			props: { accentColor: 'red', baseColor: 'zinc', tokens }
		});
		expect(inlineScripts(head)).toEqual([THEME_SCRIPT]);
		expect(head).not.toContain('<script>alert');
		const attr = /data-theme="([^"]*)"/.exec(head)?.[1] ?? '';
		const value = attr
			.replace(/&quot;/g, '"')
			.replace(/&[lg]t;/g, (m) => (m === '&lt;' ? '<' : '>'))
			.replace(/&amp;/g, '&');
		expect(JSON.parse(value)).toEqual({ a: 'red', b: 'zinc', t: tokens });
	});

	it('adds style hashes to the style directives of every policy', () => {
		const response = new Response('x', {
			headers: {
				'content-security-policy-report-only':
					"script-src 'self'; style-src-elem 'self' 'sha256-a'; report-uri /r",
				'content-security-policy': "default-src 'self'"
			}
		});
		const out = withStyleHashes(response, ['sha256-a', 'sha256-b', 'sha256-b']);
		expect(out.headers.get('content-security-policy-report-only')).toBe(
			"script-src 'self'; style-src-elem 'self' 'sha256-a' 'sha256-b'; report-uri /r"
		);
		// A policy without a style directive restricts no styles and stays as it is.
		expect(out.headers.get('content-security-policy')).toBe("default-src 'self'");
		expect(withStyleHashes(response, [])).toBe(response);
	});

	it('mode script body is constant', () => {
		const { head } = render(ThemeToggle);
		expect(inlineScripts(head)).toEqual([MODE_SCRIPT]);
		expect(inlineScripts(render(SystemMode).head)).toEqual([SYSTEM_MODE_SCRIPT]);
	});

	it('allows Kit’s inline scripts (an event’s palette) by hash', async () => {
		const d = reportOnlyDirectives([]);
		for (const hash of kitInlineScriptHashes) expect(d['script-src']).toContain(hash);
		const digest = async (s: string) =>
			`sha256-${Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('base64')}`;
		expect(await Promise.all(kitInlineScripts.map(digest))).toEqual([...kitInlineScriptHashes]);
	});
});

describe('a stored page’s policy', () => {
	// As atmo.page sent it for /p/jyc.dev on 8 Dec 2026: the configured policy plus the hash of
	// Kit's hydration script. No nonce.
	const live =
		"frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://open.spotify.com https://embed.music.apple.com https://bandcamp.com https://w.soundcloud.com https://plyr.fm https://stream.place https://www.kickstarter.com https://baserow.io https://www.baserow.io; worker-src 'self' blob:; object-src 'none'; script-src 'self' 'unsafe-hashes' 'sha256-AwpOGcmyOPva4zBGH89QxNrsBwEBwVnp3MNQ9LLJjzg=' 'sha256-55FVTxwEL0JH6rYDOYjvZqMeDNn9DxaXRARt2hnHO58=' 'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I=' https://umami-wispy-dream-8048.fly.dev https://www.youtube.com 'sha256-8NjZBIxhbwRP9nBiizmKmSyzab8rMUHjA0eYD5i7OLQ='; base-uri 'self'; report-uri /api/csp-report";

	it('has no nonce, only hashes', () => {
		expect(live).not.toMatch(/nonce-/);
	});

	// Since Kit 0.33 the configured policy also allows Kit's own inline scripts by hash, and since
	// RENDER_VERSION 3 the system mode script (after the homepage's mode script), then the
	// homepage dock's early-click script.
	const hash = (s: string) => `sha256-${createHash('sha256').update(s).digest('base64')}`;
	const systemMode = `${hash(SYSTEM_MODE_SCRIPT)}' '${hash(EARLY_CLICK_SCRIPT)}`;
	const current = live
		.replace('https://stream.place', '$& https://*.webtil.es')
		.replace("'sha256-55FVTxwEL0JH6rYDOYjvZqMeDNn9DxaXRARt2hnHO58='", `$& '${systemMode}'`)
		.replace(
			"'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I='",
			`$& ${kitInlineScriptHashes.map((h) => `'${h}'`).join(' ')}`
		);

	it('keeps only the page’s own hashes and rebuilds the header from them', async () => {
		const page = await pageCsp(live);
		expect(page).toEqual({
			scripts: ['sha256-8NjZBIxhbwRP9nBiizmKmSyzab8rMUHjA0eYD5i7OLQ='],
			styles: []
		});
		expect(await policyFor(page)).toBe(current);
	});

	it('carries a theme style hash once a style directive exists', async () => {
		const withStyle = live.replace('; base-uri', "; style-src 'self' 'sha256-theme'; base-uri");
		const page = await pageCsp(withStyle);
		expect(page.styles).toEqual(['sha256-theme']);
		// Today's configuration has no style directive: the hash is kept, the header unchanged.
		expect(await policyFor(page)).toBe(current);
	});
});

describe('csp reports', () => {
	it('summarises legacy and Reporting API reports without paths or samples', () => {
		expect(
			parseCspReports({
				'csp-report': {
					'document-uri': 'https://alice.test/p/page?secret=1',
					'effective-directive': 'frame-src',
					'blocked-uri': 'https://evil.test/x?token=abc',
					'script-sample': 'alert(document.cookie)'
				}
			})
		).toEqual([
			{ directive: 'frame-src', blocked: 'https://evil.test', page: 'alice.test/p/page' }
		]);
		expect(
			parseCspReports([
				{
					type: 'csp-violation',
					url: 'https://blento.app/bob',
					body: {
						effectiveDirective: 'script-src-elem',
						blockedURL: 'inline',
						sourceFile: 'https://blento.app/_app/x.js'
					}
				}
			])
		).toEqual([
			{
				directive: 'script-src-elem',
				blocked: 'inline',
				page: 'blento.app/bob',
				source: 'https://blento.app'
			}
		]);
	});

	it('ignores junk and caps the number of reports', () => {
		expect(parseCspReports(null)).toEqual([]);
		expect(parseCspReports('x')).toEqual([]);
		expect(parseCspReports({ 'csp-report': { 'blocked-uri': 'x' } })).toEqual([]);
		const many = Array.from({ length: 100 }, () => ({ body: { effectiveDirective: 'img-src' } }));
		expect(parseCspReports(many)).toHaveLength(10);
	});

	it('refuses large bodies', async () => {
		const big = new Request('https://x.test', { method: 'POST', body: 'x'.repeat(20_000) });
		expect(await readReportBody(big)).toBeUndefined();
		const ok = new Request('https://x.test', { method: 'POST', body: '{"a":1}' });
		expect(await readReportBody(ok)).toEqual({ a: 1 });
	});

	it('logs a violation once per window and at most 50 lines', () => {
		let now = 0;
		const limiter = new ReportLimiter(() => now);
		expect(limiter.allow('a')).toBe(true);
		expect(limiter.allow('a')).toBe(false);
		for (let i = 0; i < 100; i++) limiter.allow(String(i));
		expect(limiter.allow('new')).toBe(false);
		now = 60_000;
		expect(limiter.allow('a')).toBe(true);
	});
});
