import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ PUBLIC_IS_SELFHOSTED: '', PUBLIC_HANDLE: 'blento.app' }));
vi.mock('$app/env/public', () => env);
vi.mock('#lib/atproto/settings.ts', () => ({ BSKY_API_URL: 'https://api.test' }));
vi.mock('#lib/cards/special/UpdatedBlentos/index.ts', () => ({
	UpdatedBlentosCardDefitition: {}
}));

const request = (headers: HeadersInit = {}) => new Request('https://blento.app/', { headers });

beforeEach(() => {
	env.PUBLIC_IS_SELFHOSTED = '';
});

describe('which requests get the homepage', () => {
	it('is / on the hosted site', async () => {
		const { isHomepage } = await import('./server');
		expect(isHomepage({ request: request() })).toBe(true);
	});
	it("leaves a custom domain's / to its owner", async () => {
		const { isHomepage } = await import('./server');
		expect(isHomepage({ request: request({ 'X-Custom-Domain': 'alice.example' }) })).toBe(false);
	});
	it('leaves a self-hosted / to PUBLIC_HANDLE', async () => {
		env.PUBLIC_IS_SELFHOSTED = 'true';
		const { isHomepage } = await import('./server');
		expect(isHomepage({ request: request() })).toBe(false);
	});
});
