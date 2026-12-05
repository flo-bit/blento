import { describe, expect, it } from 'vitest';
import { safeHttpUrl, safeLinkHref } from '@atmo-dev/kit/urls';

describe('record URLs', () => {
	it.each([
		'javascript:alert(1)',
		'JaVaScRiPt:alert(1)',
		'java\nscript:alert(1)',
		'data:text/html,<script>alert(1)</script>',
		'vbscript:msgbox(1)',
		'https://user:password@example.com',
		'//example.com',
		'/local',
		'#section',
		'',
		null,
		undefined,
		42,
		{},
		'not a URL'
	])('rejects non-HTTP(S) external URLs: %s', (value) => {
		expect(safeHttpUrl(value)).toBeUndefined();
	});
	it('keeps normalized HTTP(S) destinations', () => {
		expect(safeHttpUrl('https://example.com')).toBe('https://example.com/');
		expect(safeHttpUrl('http://example.com/path?q=a#b')).toBe('http://example.com/path?q=a#b');
	});
});

describe('card navigation', () => {
	it.each(['/event/create', '#section', 'mailto:hello@example.com', 'tel:+123456'])(
		'preserves intentional app and contact links: %s',
		(value) => {
			expect(safeLinkHref(value)).toBe(value);
		}
	);
	it.each([
		'javascript:alert(1)',
		'java\nscript:alert(1)',
		'data:text/html,x',
		'//evil.test',
		'/\\evil.test',
		'/\n/evil.test',
		'file:///etc/passwd',
		'https://user:pass@example.com'
	])('rejects executable and ambiguous destinations: %s', (value) => {
		expect(safeLinkHref(value)).toBeUndefined();
	});
});
