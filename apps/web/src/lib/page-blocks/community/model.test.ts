import { describe, expect, it } from 'vitest';
import { lettering, pixelType } from './lettering.ts';
import { design, destination, embed, postLink, presets, siteName, stamps } from './model.ts';

describe('community links', () => {
	it('keeps bare websites separate from explicit Atmosphere handles', () => {
		expect(destination(' alex.example/notes ')).toBe('https://alex.example/notes');
		expect(destination('@Alex.example')).toBe('https://bsky.app/profile/alex.example');
		expect(siteName('https://bsky.app/profile/alex.example')).toBe('alex.example');
		expect(siteName('http://www.example.org')).toBe('example.org');
	});
	it('only accepts intentional website destinations', () => {
		for (const bad of [
			{},
			null,
			'javascript:alert(1)',
			'mailto:name@example.org',
			'data:text/html,test',
			'@alex',
			'@a.example/path',
			'https://anyone:password@other.example',
			'https://a.example\\@b.example',
			'https://bad site.example'
		])
			expect(destination(bad)).toBeUndefined();
	});
	it('uses the existing guestbook URI and canonical post link', () => {
		const href = 'https://bsky.app/profile/name.example/post/3kabc';
		expect(postLink(`${href}?utm_source=test`)).toEqual({
			href,
			uri: 'at://name.example/app.bsky.feed.post/3kabc'
		});
		expect(postLink(href.replace('name.example', 'did:web:name.example'))?.uri).toBe(
			'at://did:web:name.example/app.bsky.feed.post/3kabc'
		);
		expect(postLink(href.replace('name.example', 'did:example:atmo-guest'))).toBeUndefined();
		expect(postLink(href.replace('bsky.app', 'other.example'))).toBeUndefined();
		expect(postLink('https://bsky.app/profile/name.example')).toBeUndefined();
	});
});
describe('portable buttons', () => {
	it('balances long labels and falls back for glyphs without a pixel drawing', () => {
		expect(lettering('Sunset Radio', 57)).toEqual(['Sunset', 'Radio']);
		expect(lettering('My site', 57)).toEqual(['My site']);
		expect(pixelType('HELLO', 57, 11, 54, 15)).toMatch(/^M[\d hvzM-]+$/);
		expect(pixelType('星', 57, 11, 54, 15)).toBeUndefined();
		expect(pixelType('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 57, 11, 54, 15)).toBeUndefined();
	});
	it('validates paint, type sizes, stamps and other record values before drawing', () => {
		expect(
			design({
				paper: 'var(--test)',
				ink: 'url(foo)',
				size: 9.5,
				art: '111',
				pattern: 'oops',
				border: 'dashed',
				font: []
			})
		).toEqual(design(null));
		for (const art of Object.values(stamps)) expect(art).toMatch(/^[01]{81}$/);
		for (const preset of presets)
			expect(design(preset)).toMatchObject({
				ink: preset.ink,
				paper: preset.paper,
				border: preset.border,
				art: preset.art
			});
	});
	it('embeds a single PNG with attribute escaping; does not embed arbitrary markup or URLs', () => {
		const png = 'data:image/png;base64,abcd';
		expect(embed('a.example/?a=1&b=2', '"><a href="&', png)).toBe(
			`<a href="https://a.example/?a=1&amp;b=2"><img src="${png}" alt="&quot;&gt;&lt;a href=&quot;&amp;" width="88" height="31"></a>`
		);
		expect(embed('javascript:alert(1)', 'name', png)).toBe('');
		expect(embed('a.example', 'name', `${png}" onerror="`)).toBe('');
	});
});
