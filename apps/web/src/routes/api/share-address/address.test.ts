import { expect, it, vi } from 'vitest';
import { GET } from './+server.ts';

const owner = 'did:example:noor';
const get = vi.hoisted(() => vi.fn());
vi.mock('#lib/server/platform.ts', () => ({
	getPlatform: () => ({ env: { CUSTOM_DOMAINS: { get } } })
}));
vi.mock('$app/env/public', () => ({
	PUBLIC_DOMAIN: 'https://atmo.page',
	PUBLIC_SUBDOMAINS: 'true',
	PUBLIC_SUBDOMAIN_ROOT: 'atmo.page'
}));

function address(did: string | null, custom = false) {
	const url = new URL('https://atmo.page/api/share-address?host=studio.example.org');
	const request = new Request(url, {
		headers: { 'x-expected-did': owner, ...(custom && { 'X-Custom-Domain': 'studio.example.org' }) }
	});
	return GET({ request, url, locals: { did } } as unknown as Parameters<typeof GET>[0]);
}

it('checks the owner session and domain binding only on the app origin', async () => {
	for (const denied of [
		await address(null),
		await address('did:example:other'),
		await address(owner, true)
	]) {
		expect(denied.status).toBe(403);
		expect(denied.headers.get('cache-control')).toBe('private, no-store');
	}
	expect(get).not.toHaveBeenCalled();
	get.mockResolvedValueOnce('did:example:other').mockResolvedValueOnce(owner);
	expect(await (await address(owner)).json()).toBeNull();
	const response = await address(owner);
	expect(response.headers.get('cache-control')).toBe('private, no-store');
	expect(await response.json()).toBe('https://studio.example.org/');
	expect(get).toHaveBeenLastCalledWith('studio.example.org');
});
