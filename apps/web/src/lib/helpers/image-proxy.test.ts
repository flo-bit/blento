import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../../routes/api/image-proxy/+server';

const upstream = vi.fn<typeof fetch>();
function request(target = 'https://images.example/photo', did: string | null = 'did:plc:example') {
	return {
		url: new URL(`https://blento.app/api/image-proxy?url=${encodeURIComponent(target)}`),
		locals: { did }
	} as Parameters<typeof GET>[0];
}
beforeEach(() => {
	vi.stubGlobal('fetch', upstream);
});
afterEach(() => {
	vi.unstubAllGlobals();
	upstream.mockReset();
});

describe('image proxy', () => {
	it('requires authentication before fetching', async () => {
		await expect(GET(request(undefined, null))).rejects.toMatchObject({ status: 401 });
		expect(upstream).not.toHaveBeenCalled();
	});
	it.each([
		'http://127.0.0.1/x.png',
		'http://169.254.169.254/x',
		'http://localhost/x',
		'http://localhost./x',
		'http://metadata.google.internal./x',
		'http://100.64.0.1/x',
		'http://100.127.255.254/x',
		'http://198.18.0.1/x',
		'http://198.19.255.254/x',
		'file:///etc/passwd'
	])('rejects blocked initial targets: %s', async (url) => {
		await expect(GET(request(url))).rejects.toMatchObject({ status: 400 });
		expect(upstream).not.toHaveBeenCalled();
	});
	it.each([301, 302, 303, 307, 308])('does not follow upstream %s redirects', async (status) => {
		upstream.mockResolvedValue(
			new Response(null, {
				status,
				headers: { Location: 'http://169.254.169.254/latest/meta-data' }
			})
		);
		await expect(GET(request())).rejects.toMatchObject({ status: 400 });
		expect(upstream).toHaveBeenCalledExactlyOnceWith(
			new URL('https://images.example/photo'),
			expect.objectContaining({ redirect: 'manual', signal: expect.any(AbortSignal) })
		);
	});
	it.each([
		'image/svg+xml',
		'IMAGE/SVG+XML; charset=utf-8',
		'image/svg',
		'image/html',
		'text/html',
		'application/xhtml+xml',
		'application/octet-stream'
	])('does not serve active/unsupported MIME types: %s', async (type) => {
		upstream.mockResolvedValue(
			new Response('<svg onload="alert(1)"></svg>', { headers: { 'Content-Type': type } })
		);
		await expect(GET(request())).rejects.toMatchObject({ status: 400 });
	});
	it.each(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/bmp'])(
		'serves %s only with navigation and cache protections',
		async (type) => {
			upstream.mockResolvedValue(
				new Response('image bytes', { headers: { 'Content-Type': type } })
			);
			const response = await GET(request());
			expect(response.headers.get('Content-Type')).toBe(type);
			expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
			expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
			expect(response.headers.get('Content-Security-Policy')).toContain("script-src 'none'");
			expect(response.headers.get('Content-Security-Policy')).toContain('sandbox');
			expect(response.headers.get('Content-Disposition')).toMatch(/^attachment; filename="image\./);
			expect(response.headers.get('Cache-Control')).toBe('private, no-store');
			expect(await response.text()).toBe('image bytes');
		}
	);
	it('rejects bodies above the size limit', async () => {
		upstream.mockResolvedValue(
			new Response(new Uint8Array(10 * 1024 * 1024 + 1), {
				headers: { 'Content-Type': 'image/png' }
			})
		);
		await expect(GET(request())).rejects.toMatchObject({ status: 413 });
	});
	it('rejects an oversized declared Content-Length without reading the body', async () => {
		upstream.mockResolvedValue(
			new Response('small', {
				headers: { 'Content-Type': 'image/png', 'Content-Length': String(50 * 1024 * 1024) }
			})
		);
		await expect(GET(request())).rejects.toMatchObject({ status: 413 });
	});
	it('normalizes a permitted MIME type instead of reflecting upstream parameters', async () => {
		upstream.mockResolvedValue(
			new Response('image bytes', { headers: { 'Content-Type': 'Image/PNG; charset=utf-8' } })
		);
		expect((await GET(request())).headers.get('Content-Type')).toBe('image/png');
	});
});
