import { expect, it } from 'vitest';
import { allowedDids, canWriteAtmo } from './flags.ts';

const alice = 'did:plc:alice';
const bob = 'did:plc:bob';
const enabled = { PUBLIC_ATMO_WRITE: '1' };

it('requires a signed-in owner and an explicit write switch', () => {
	expect(canWriteAtmo({}, alice)).toBe(false);
	expect(canWriteAtmo({ PUBLIC_ATMO_WRITE: 'true' }, alice)).toBe(false);
	expect(canWriteAtmo(enabled, null)).toBe(false);
	expect(allowedDids(enabled)).toBeNull();
	expect(canWriteAtmo(enabled, alice)).toBe(true);
	expect(canWriteAtmo(enabled, bob)).toBe(true);
});

it('restricts publishing to the configured DIDs and fails closed for empty lists', () => {
	const flags = { ...enabled, PUBLIC_ATMO_WRITE_DIDS: ` ${alice}, ${alice}, ` };
	expect(allowedDids(flags)).toEqual(new Set([alice]));
	expect(canWriteAtmo(flags, alice)).toBe(true);
	expect(canWriteAtmo(flags, bob)).toBe(false);
	for (const list of ['', ' ', ','])
		expect(canWriteAtmo({ ...enabled, PUBLIC_ATMO_WRITE_DIDS: list }, alice)).toBe(false);
});
