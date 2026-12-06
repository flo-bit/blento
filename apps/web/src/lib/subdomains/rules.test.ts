import { describe, expect, it } from 'vitest';
import { MAX_LENGTH, isValidName, nameProblem, suggestName } from './rules';

describe('subdomain name rules', () => {
	it.each(['flo-bit', 'abc', 'a1b2', '123', 'x'.repeat(MAX_LENGTH)])('allows %s', (name) => {
		expect(nameProblem(name)).toBeUndefined();
	});
	it.each([
		['ab', 'length'],
		['x'.repeat(MAX_LENGTH + 1), 'length'],
		['Flo', 'characters'],
		['flo_bit', 'characters'],
		['flo.bit', 'characters'],
		['flö', 'characters'],
		['-flo', 'hyphen'],
		['flo-', 'hyphen'],
		['flo--bit', 'hyphen'],
		['www', 'reserved'],
		['api', 'reserved'],
		['admin', 'reserved'],
		['atmo', 'reserved'],
		['page', 'reserved'],
		['blento', 'reserved'],
		['rsvp', 'reserved'],
		['atmo-chat', 'reserved'],
		['xn--nxa', 'hyphen']
	])('rejects %s (%s)', (name, problem) => {
		expect(nameProblem(name)).toBe(problem);
	});
	it('suggests a name from the handle', () => {
		expect(suggestName('flo-bit.dev')).toBe('flo-bit');
		expect(suggestName('Alice.bsky.social')).toBe('alice');
		expect(suggestName('handle.invalid')).toBe('');
		expect(suggestName('did:plc:abc')).toBe('');
		expect(suggestName('-x_y-.example')).toBe('x-y');
		expect(isValidName(suggestName('a'.repeat(40) + '.com'))).toBe(true);
	});
});
