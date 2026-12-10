import { describe, expect, it } from 'vitest';
import { allowedDids, canWriteAtmo, editorFor } from './flags.ts';

const alice = 'did:plc:alice';
const bob = 'did:plc:bob';

describe('page.atmo flags', () => {
	it('defaults to the legacy editor and no page.atmo writes', () => {
		expect(editorFor({}, alice)).toBe('legacy');
		expect(canWriteAtmo({}, alice)).toBe(false);
		expect(editorFor({ PUBLIC_EDITOR: 'legacy', PUBLIC_ATMO_WRITE: '1' }, alice)).toBe('legacy');
		// Only the exact values switch anything on.
		expect(editorFor({ PUBLIC_EDITOR: 'true' }, alice)).toBe('legacy');
		expect(canWriteAtmo({ PUBLIC_ATMO_WRITE: 'true' }, alice)).toBe(false);
	});

	it('switches the editor and the write path separately', () => {
		expect(editorFor({ PUBLIC_EDITOR: 'atmo' }, alice)).toBe('atmo');
		expect(canWriteAtmo({ PUBLIC_EDITOR: 'atmo' }, alice)).toBe(false);
		expect(canWriteAtmo({ PUBLIC_EDITOR: 'atmo', PUBLIC_ATMO_WRITE: '1' }, alice)).toBe(true);
	});

	it('with an allowlist, only those accounts get either', () => {
		const flags = {
			PUBLIC_EDITOR: 'atmo',
			PUBLIC_ATMO_WRITE: '1',
			PUBLIC_ATMO_WRITE_DIDS: ` ${alice} , did:plc:carol,`
		};
		expect(allowedDids(flags)).toEqual(new Set([alice, 'did:plc:carol']));
		expect(editorFor(flags, alice)).toBe('atmo');
		expect(canWriteAtmo(flags, alice)).toBe(true);
		expect(editorFor(flags, bob)).toBe('legacy');
		expect(canWriteAtmo(flags, bob)).toBe(false);
		expect(editorFor(flags, null)).toBe('legacy');
		expect(canWriteAtmo(flags, undefined)).toBe(false);
		// The list alone switches nothing on.
		expect(editorFor({ PUBLIC_ATMO_WRITE_DIDS: alice }, alice)).toBe('legacy');
		expect(canWriteAtmo({ PUBLIC_ATMO_WRITE_DIDS: alice }, alice)).toBe(false);
	});

	it('a list that is set but names nobody allows nobody', () => {
		for (const value of ['', ' ', ',', ' , ']) {
			const flags = {
				PUBLIC_EDITOR: 'atmo',
				PUBLIC_ATMO_WRITE: '1',
				PUBLIC_ATMO_WRITE_DIDS: value
			};
			expect(allowedDids(flags)).toEqual(new Set());
			expect(editorFor(flags, bob)).toBe('legacy');
			expect(canWriteAtmo(flags, bob)).toBe(false);
			expect(canWriteAtmo(flags, undefined)).toBe(false);
		}
		// Not set at all: no list.
		expect(allowedDids({ PUBLIC_ATMO_WRITE_DIDS: undefined })).toBeNull();
		expect(canWriteAtmo({ PUBLIC_ATMO_WRITE: '1' }, bob)).toBe(true);
	});

	it('v3 for the allowlist, the atmo editor on request', () => {
		const flags = { PUBLIC_EDITOR: 'v3', PUBLIC_ATMO_WRITE: '1', PUBLIC_ATMO_WRITE_DIDS: alice };
		expect(editorFor(flags, alice)).toBe('v3');
		expect(editorFor(flags, alice, 'atmo')).toBe('atmo');
		expect(editorFor(flags, alice, 'legacy')).toBe('v3');
		expect(editorFor(flags, bob)).toBe('legacy');
		expect(editorFor(flags, bob, 'atmo')).toBe('legacy');
		expect(editorFor({ PUBLIC_EDITOR: 'atmo' }, alice, 'atmo')).toBe('atmo');
		// Without a DID list, v3 is nobody's: the atmo editor, as PUBLIC_EDITOR=atmo would give.
		expect(editorFor({ PUBLIC_EDITOR: 'v3' }, alice)).toBe('atmo');
		expect(editorFor({}, alice, 'atmo')).toBe('legacy');
	});
});
