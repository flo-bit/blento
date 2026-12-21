import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { count, productOrigin, productPath } from './product.ts';
import { productRequest, recordProduct } from './server/product.ts';

const env = vi.hoisted(() => ({
	PRODUCT_EVENTS: { writeDataPoint: vi.fn() } as
		{ writeDataPoint: ReturnType<typeof vi.fn> } | undefined,
	ANALYTICS: { writeDataPoint: vi.fn() }
}));
vi.mock('./server/platform.ts', () => ({ getPlatform: () => ({ env }) }));
const network = vi.fn();
const endpoint = productOrigin + productPath;

beforeEach(() => {
	vi.stubEnv('DEV', false);
	vi.stubGlobal('location', new URL('https://atmo.page/private/edit?draft=private'));
	vi.stubGlobal('fetch', network.mockResolvedValue(new Response()));
});
afterEach(() => {
	expect(env.ANALYTICS.writeDataPoint).not.toHaveBeenCalled();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	vi.clearAllMocks();
});

it('sends one fixed same-origin request with only an allowlisted token', () => {
	count('first_edit');
	expect(network.mock.calls).toEqual([
		[
			endpoint,
			{
				method: 'POST',
				mode: 'same-origin',
				credentials: 'omit',
				referrerPolicy: 'no-referrer',
				redirect: 'error',
				keepalive: true,
				headers: { 'X-Atmo-Event': 'first_edit' }
			}
		]
	]);
});

it('does not send from dev, other origins, or for non-counters', () => {
	count('private' as never);
	count('sign_in_complete' as never);
	vi.stubEnv('DEV', true);
	count('home');
	vi.stubEnv('DEV', false);
	for (const origin of [
		'https://site.test',
		'https://alice.atmo.page',
		'http://localhost:5173',
		'http://atmo.page'
	]) {
		vi.stubGlobal('location', new URL(origin));
		count('home');
	}
	expect(network).not.toHaveBeenCalled();
});

it('drops rejected and throwing fetches without retries', async () => {
	network.mockRejectedValueOnce(new Error()).mockImplementationOnce(() => {
		throw new Error();
	});
	count('share_copy');
	count('share_native');
	await Promise.resolve();
	expect(network).toHaveBeenCalledTimes(2);
});

function post(headers = {}, body?: string, url = endpoint) {
	const request = new Request(url, {
		method: 'POST',
		body,
		headers: {
			origin: productOrigin,
			'sec-fetch-site': 'same-origin',
			'x-atmo-event': 'home',
			...headers
		}
	});
	return productRequest(request, new URL(url));
}

it('records only the token on the production binding; callback completion is server-only', () => {
	expect(post().status).toBe(204);
	expect(post({ origin: 'null', 'x-atmo-event': 'start_template' }).status).toBe(204);
	recordProduct(productOrigin, 'sign_in_complete');
	expect(env.PRODUCT_EVENTS?.writeDataPoint.mock.calls).toEqual([
		[{ blobs: ['home'] }],
		[{ blobs: ['start_template'] }],
		[{ blobs: ['sign_in_complete'] }]
	]);
});

it('rejects foreign, credentialed, malformed and unbounded input without reading the body', () => {
	for (const headers of [
		{ origin: 'https://other.example' },
		{ 'sec-fetch-site': 'same-site' },
		{ cookie: 'a=b' },
		{ referer: productOrigin },
		{ authorization: 'test' },
		...['', 'home, home', 'home/private', 'sign_in_complete', 'constructor', 'x'.repeat(5000)].map(
			(value) => ({ 'x-atmo-event': value })
		)
	])
		expect(post(headers).status).toBe(400);
	for (const url of [
		endpoint + '?extra=1',
		'https://other.example' + productPath,
		'https://alice.atmo.page' + productPath
	])
		expect(post({}, undefined, url).status).toBe(400);
	expect(post({}, 'x'.repeat(50000)).status).toBe(400);
	recordProduct('https://other.example', 'sign_in_complete');
	expect(env.PRODUCT_EVENTS?.writeDataPoint).not.toHaveBeenCalled();
});

it('silently drops events on unavailable or failing bindings, never using pageviews', () => {
	const saved = env.PRODUCT_EVENTS!;
	saved.writeDataPoint.mockImplementationOnce(() => {
		throw new Error();
	});
	expect(post().status).toBe(204);
	env.PRODUCT_EVENTS = undefined;
	try {
		expect(post().status).toBe(204);
	} finally {
		env.PRODUCT_EVENTS = saved;
	}
	expect(saved.writeDataPoint).toHaveBeenCalledTimes(1);
});
