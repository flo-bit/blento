import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/public', () => ({
	PUBLIC_SUBDOMAINS: 'true',
	PUBLIC_SUBDOMAIN_ROOT: 'atmo.page'
}));

const { showsHomepage } = await import('./route.ts');

const at = (url: string, headers: HeadersInit = {}) => new Request(url, { headers });
const on = { PUBLIC_HOMEPAGE: '1', isEditRoute: false };

describe('the homepage at /', () => {
	it('shows on the canonical host when the deployment has one', () => {
		expect(showsHomepage({ ...on, request: at('https://atmo.page/') })).toBe(true);
	});

	it('keeps the site of PUBLIC_HANDLE where the flag is off (blento.app)', () => {
		expect(showsHomepage({ isEditRoute: false, request: at('https://blento.app/') })).toBe(false);
		expect(
			showsHomepage({ PUBLIC_HOMEPAGE: 'true', isEditRoute: false, request: at('https://x/') })
		).toBe(false);
	});

	it('never replaces a site: handles, the editor, subdomains, custom domains', () => {
		expect(showsHomepage({ ...on, actor: 'flo-bit.dev', request: at('https://atmo.page/') })).toBe(
			false
		);
		expect(showsHomepage({ ...on, isEditRoute: true, request: at('https://atmo.page/') })).toBe(
			false
		);
		expect(showsHomepage({ ...on, request: at('https://flo-bit.atmo.page/') })).toBe(false);
		expect(
			showsHomepage({
				...on,
				request: at('https://atmo.page/', { 'X-Custom-Domain': 'alice.example' })
			})
		).toBe(false);
	});
});
