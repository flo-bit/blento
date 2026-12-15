import { describe, expect, it } from 'vitest';
import { contactAddress, countNames, typedLinks } from './add-search.ts';
import { elements, matches } from './registry.ts';

describe('the Add search field', () => {
	it('keeps full links exactly as pasted', () => {
		expect(typedLinks(' https://a.example/x?y=1,2 ')).toEqual({
			links: ['https://a.example/x?y=1,2'],
			bare: false
		});
		expect(typedLinks('https://a.example\nhttps://b.example')?.links).toHaveLength(2);
		expect(typedLinks('at://did:plc:abc/app.example/1')?.links).toEqual([
			'at://did:plc:abc/app.example/1'
		]);
	});
	it('separates lists joined by commas or semicolons', () => {
		expect(typedLinks('https://a.example, https://b.example;https://c.example')?.links).toEqual([
			'https://a.example',
			'https://b.example',
			'https://c.example'
		]);
	});
	it('accepts addresses without a scheme and marks them as possible names', () => {
		expect(typedLinks('example.com')).toEqual({ links: ['https://example.com'], bare: true });
		expect(typedLinks('www.example.com/x?y=1 github.com/sol-example')).toEqual({
			links: ['https://www.example.com/x?y=1', 'https://github.com/sol-example'],
			bare: true
		});
	});
	it('finds the links in a sentence, without its punctuation', () => {
		expect(typedLinks('my site: https://a.example/x. And (https://b.example)')).toEqual({
			links: ['https://a.example/x', 'https://b.example'],
			bare: false
		});
	});
	it('leaves names, numbers, mailboxes and unsafe addresses to search', () => {
		for (const value of [
			'',
			'music',
			'photo gallery',
			'1.2',
			'v2.0',
			'hello@example.com',
			'https://user:pass@example.com',
			'example.com\\x',
			'see example.com for more',
			'localhost:3000'
		])
			expect(typedLinks(value), value).toBeNull();
	});
	it('recognises a lone mailbox or international number', () => {
		expect(contactAddress('hello@example.com')).toEqual({
			href: 'mailto:hello@example.com',
			kind: 'Email'
		});
		expect(contactAddress('+49 170 1234567')).toEqual({ href: 'tel:+491701234567', kind: 'Phone' });
		for (const value of ['', 'example.com', '0170 1234567', 'mailto:a@b.example', 'a@b', '+12'])
			expect(contactAddress(value), value).toBeNull();
	});
	it('summarises a batch', () => {
		expect(countNames(['Link', 'YouTube', 'Link'])).toBe('2 × Link, YouTube');
	});
	it('finds social and contact cards by the words people type', () => {
		const found = (query: string) =>
			elements.filter((entry) => matches(entry, [query])).map((entry) => entry.name);
		for (const word of ['twitter', 'linkedin', 'twitch', 'socials']) {
			expect(found(word), word).toContain('Social icons');
			expect(found(word), word).toContain('Big social icon');
		}
		for (const word of ['email', 'phone', 'mail']) expect(found(word), word).toContain('Button');
		expect(found('website')).toContain('Link');
	});
});
