import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../../routes/api/links/+server';
import { parsePreview } from './link-preview';

const upstream = vi.fn<typeof fetch>();
function request(link = 'https://example.com/post', did: string | null = 'did:plc:example') {
	return {
		url: new URL(`https://atmo.page/api/links?link=${encodeURIComponent(link)}`),
		locals: { did }
	} as Parameters<typeof GET>[0];
}
function html(body: string, init: ResponseInit = {}) {
	return new Response(body, {
		status: 200,
		headers: { 'content-type': 'text/html; charset=utf-8' },
		...init
	});
}
function redirect(location: string, status = 301) {
	return new Response(null, { status, headers: { location } });
}

beforeEach(() => vi.stubGlobal('fetch', upstream));
afterEach(() => {
	vi.unstubAllGlobals();
	upstream.mockReset();
});

const PAGE = `<!doctype html><html><head>
<meta charset="utf-8">
<title>Fallback &amp; title</title>
<meta property="og:title" content="Hello &quot;world&quot;">
<meta name="description" content="  A   page  ">
<meta property='og:image' content='/og.png'>
<link rel="shortcut icon" href="/favicon.png">
<link rel=apple-touch-icon href=https://cdn.example/touch.png>
</head><body><meta property="og:title" content="not this"></body></html>`;

describe('parsePreview', () => {
	it('reads og tags, description and the largest icon, resolving relative URLs', () => {
		expect(parsePreview(PAGE, new URL('https://example.com/a/b'))).toEqual({
			url: 'https://example.com/a/b',
			title: 'Hello "world"',
			description: 'A page',
			images: ['https://example.com/og.png'],
			favicons: ['https://cdn.example/touch.png']
		});
	});
	it('falls back to <title>, twitter tags and /favicon.ico', () => {
		const preview = parsePreview(
			'<head><title>Just &#x41; title</title><meta name="twitter:image" content="https://x.example/i.jpg"></head>',
			new URL('https://example.com/')
		);
		expect(preview.title).toBe('Just A title');
		expect(preview.images).toEqual(['https://x.example/i.jpg']);
		expect(preview.favicons).toEqual(['https://example.com/favicon.ico']);
	});
	it('drops non-http image and icon URLs', () => {
		const preview = parsePreview(
			'<meta property="og:image" content="javascript:alert(1)"><link rel="icon" href="data:image/png;base64,AA">',
			new URL('https://example.com/')
		);
		expect(preview.images).toEqual([]);
		expect(preview.favicons).toEqual(['https://example.com/favicon.ico']);
	});
	it('decodes every named HTML entity', () => {
		const preview = parsePreview(
			'<head><meta property="og:title" content="Caf&eacute; &mdash; Men&uuml; &hellip;"></head>',
			new URL('https://example.com/')
		);
		expect(preview.title).toBe('Café — Menü …');
	});
	it('stays fast on hostile markup', () => {
		const start = performance.now();
		parsePreview('<meta '.repeat(50_000) + '<title>'.repeat(50_000), new URL('https://e.com/'));
		expect(performance.now() - start).toBeLessThan(1000);
	});
});

describe('/api/links', () => {
	it('requires authentication before fetching', async () => {
		expect((await GET(request(undefined, null))).status).toBe(401);
		expect(upstream).not.toHaveBeenCalled();
	});
	it.each([
		'http://127.0.0.1/',
		'http://169.254.169.254/latest',
		'http://localhost/',
		'http://[::1]/',
		'http://metadata.google.internal./',
		'file:///etc/passwd'
	])('rejects blocked links: %s', async (link) => {
		expect((await GET(request(link))).status).toBe(400);
		expect(upstream).not.toHaveBeenCalled();
	});
	it('returns the preview, fetched with redirect: manual, a timeout and no caching', async () => {
		upstream.mockResolvedValue(html(PAGE));
		const response = await GET(request());
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('private, no-store');
		expect(await response.json()).toMatchObject({ title: 'Hello "world"' });
		const [target, init] = upstream.mock.calls[0];
		expect(String(target)).toBe('https://example.com/post');
		expect(init?.redirect).toBe('manual');
		expect(init?.signal).toBeInstanceOf(AbortSignal);
	});
	it('follows a redirect to the same host or its www twin, checking each hop', async () => {
		upstream
			.mockResolvedValueOnce(redirect('https://www.example.com/post'))
			.mockResolvedValueOnce(redirect('/final', 308))
			.mockResolvedValueOnce(html(PAGE));
		const response = await GET(request());
		expect(response.status).toBe(200);
		expect((await response.json()).url).toBe('https://www.example.com/final');
		expect(upstream.mock.calls.map(([u]) => String(u))).toEqual([
			'https://example.com/post',
			'https://www.example.com/post',
			'https://www.example.com/final'
		]);
		for (const [, init] of upstream.mock.calls) expect(init?.redirect).toBe('manual');
	});
	it.each([
		'http://127.0.0.1/admin',
		'http://localhost/',
		'https://evil.example/',
		'http://example.com.evil.example/'
	])('refuses a redirect to %s without fetching it', async (location) => {
		upstream.mockResolvedValueOnce(redirect(location));
		expect((await GET(request())).status).toBe(400);
		expect(upstream).toHaveBeenCalledTimes(1);
	});
	it('stops after a few redirects', async () => {
		upstream.mockImplementation(async () => redirect('https://example.com/loop'));
		expect((await GET(request())).status).toBe(502);
		expect(upstream.mock.calls.length).toBeLessThanOrEqual(6);
	});
	it('reads at most 1 MB of the page', async () => {
		let pulled = 0;
		const chunk = new TextEncoder().encode('<!-- ' + 'x'.repeat(64 * 1024) + ' -->');
		const body = new ReadableStream<Uint8Array>({
			pull(controller) {
				pulled += chunk.byteLength;
				if (pulled > 50 * 1024 * 1024) controller.close();
				else controller.enqueue(chunk);
			}
		});
		upstream.mockResolvedValue(new Response(body, { headers: { 'content-type': 'text/html' } }));
		expect((await GET(request())).status).toBe(200);
		expect(pulled).toBeLessThan(2 * 1024 * 1024);
	});
	it('decodes the page in the charset its <meta> declares', async () => {
		const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
		// "你好" in GBK; the header names no charset, as many Chinese sites send it.
		const bytes = new Uint8Array([
			...ascii('<html><head><meta charset="gbk"><title>'),
			0xc4,
			0xe3,
			0xba,
			0xc3,
			...ascii('</title></head></html>')
		]);
		upstream.mockResolvedValue(new Response(bytes, { headers: { 'content-type': 'text/html' } }));
		expect(await (await GET(request())).json()).toMatchObject({ title: '你好' });
	});
	it('does not read a body that is not HTML', async () => {
		upstream.mockResolvedValue(
			new Response('binary', { headers: { 'content-type': 'application/pdf' } })
		);
		const response = await GET(request('https://example.com/file.pdf'));
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({ title: '', images: [] });
	});
	it('reports upstream errors and network failures as 502', async () => {
		upstream.mockResolvedValueOnce(html('', { status: 404 }));
		expect((await GET(request())).status).toBe(502);
		upstream.mockRejectedValueOnce(new TypeError('fetch failed'));
		vi.spyOn(console, 'error').mockImplementationOnce(() => {});
		expect((await GET(request())).status).toBe(502);
	});
});
