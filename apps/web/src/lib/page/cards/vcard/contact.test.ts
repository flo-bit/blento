import { expect, it } from 'vitest';
import { contactOf, qrBytes } from './contact.ts';

const card = (...lines: string[]) =>
	['BEGIN:VCARD', 'VERSION:4.0', ...lines, 'END:VCARD'].join('\r\n');

it('unfolds Unicode text, parameterized and grouped values without exposing unrelated fields', () => {
	const source = card(
		'FN;LANGUAGE=ja:光',
		'\t子 🌷',
		'ORG:North\\; East\\, Inc.;Sales',
		'item1.EMAIL;TYPE="work:office":sun@',
		' example.org',
		'TEL;VALUE=uri:tel:+1 (202) 555-0148',
		'URL:https://example.org/光',
		'BDAY:19990101',
		'NOTE:personal',
		'ADR:;;Street;;;;'
	);
	expect(contactOf(source)).toEqual({
		name: '光子 🌷',
		org: 'North; East, Inc.',
		title: '',
		available: true,
		actions: [
			{ kind: 'EMAIL', label: 'sun@example.org', href: 'mailto:sun@example.org' },
			{ kind: 'TEL', label: '+1 (202) 555-0148', href: 'tel:+12025550148' },
			{ kind: 'URL', label: 'https://example.org/光', href: 'https://example.org/%E5%85%89' }
		]
	});
	expect(new TextDecoder().decode(Uint8Array.from(qrBytes(source)!, (c) => c.charCodeAt(0)))).toBe(
		source
	);
});

it('prefers FN but falls back to structured names and first valid actions', () => {
	const source = card(
		'N:Lee;Zoë;;Dr.;',
		'EMAIL:bad',
		'EMAIL:zoe+work@example.org',
		'email:other@example.org'
	);
	expect(contactOf(source)).toMatchObject({
		name: 'Dr. Zoë Lee',
		actions: [{ href: 'mailto:zoe+work@example.org' }]
	});
	expect(contactOf(card('N:Lee;Zoë;;;', 'FN:Z')).name).toBe('Z');
});

it('does not turn unsupported, malformed or unsafe fields into actions', () => {
	expect(
		contactOf(
			card(
				'EMAIL:a@example.org?bcc=x@y.example',
				'EMAIL:a%0d%0abcc@example.org',
				'URL:javascript:alert(1)',
				'URL:https://user:pass@example.org',
				'URL:https://.',
				'URL://example.org',
				'TEL:+12;ext=34',
				'TEL:123*456#',
				'TEL:++12345',
				'EMAIL;ENCODING=QUOTED-PRINTABLE:x@example.org'
			)
		).actions
	).toEqual([]);
	for (const source of [
		'',
		card(),
		card('FN:'),
		'EMAIL:x@example.org',
		card('FN:One') + '\n' + card('FN:Two')
	])
		expect(contactOf(source)).toMatchObject({ available: false, actions: [] });
});

it('keeps large contacts available even beyond QR capacity in bytes', () => {
	const source = card(`FN:${'🌷'.repeat(1000)}`);
	expect(contactOf(source).available).toBe(true);
	expect(qrBytes(source)).toBeUndefined();
});
