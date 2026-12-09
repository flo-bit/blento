import { describe, expect, it } from 'vitest';
import { avatarHref } from './profile-link.ts';

describe('avatarHref', () => {
	it("links to the site's own address on atmo.page/p/<handle>, as blento.app did", () => {
		expect(avatarHref('/p/roomy.space', 'https://buy.roomy.space')).toBe('https://buy.roomy.space');
		expect(avatarHref('/p/flo-bit.dev', 'https://me.flo-bit.dev/blog')).toBe(
			'https://me.flo-bit.dev/blog'
		);
	});

	it('links home where the site is served at its own root', () => {
		expect(avatarHref('', 'https://buy.roomy.space')).toBe('/');
	});

	it('links home without an address or with an unsafe one', () => {
		expect(avatarHref('/p/a.example', undefined)).toBe('/p/a.example');
		for (const bad of [
			'javascript:alert(1)',
			'http://plain.example',
			'https://user:pw@x.example',
			'data:text/html,x',
			'not a url'
		]) {
			expect(avatarHref('/p/a.example', bad)).toBe('/p/a.example');
		}
	});
});
