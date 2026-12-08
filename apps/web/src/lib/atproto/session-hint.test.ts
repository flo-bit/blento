import { describe, expect, it } from 'vitest';
import { HINT_MAX_AGE, hasHint, hintChange, sentSession, sessionState } from './session-hint';

describe('signed-in hint', () => {
	it('reads the hint and the session cookie from a Cookie header', () => {
		expect(hasHint('a=1; signed_in=1; b=2')).toBe(true);
		expect(hasHint('signed_in=0')).toBe(false);
		expect(hasHint('not_signed_in=1')).toBe(false);
		expect(hasHint('')).toBe(false);
		expect(sentSession('x=1; did=abc.sig')).toBe('abc.sig');
		expect(sentSession('x=1')).toBeUndefined();
	});

	it('follows the session the request ends with', () => {
		// Signed in (restored, or set by the OAuth callback).
		expect(sessionState({ did: 'did:plc:a', current: 's', sent: 's' })).toBe(true);
		expect(sessionState({ did: null, current: 'new', sent: undefined })).toBe(true);
		// Signed out, or the session cookie cleared during the request.
		expect(sessionState({ did: null, current: undefined, sent: 's' })).toBe(false);
		expect(sessionState({ did: null, current: undefined, sent: undefined })).toBe(false);
		// Restoration failed for now: leave the hint as it is.
		expect(sessionState({ did: null, current: 's', sent: 's' })).toBeUndefined();
	});

	it('sets, clears or leaves the hint', () => {
		expect(hintChange('', true)).toEqual({ value: '1', maxAge: HINT_MAX_AGE });
		expect(hintChange('signed_in=1', true)).toBeUndefined();
		expect(hintChange('signed_in=1', false)).toEqual({ value: '', maxAge: 0 });
		expect(hintChange('', false)).toBeUndefined();
		expect(hintChange('signed_in=1', undefined)).toBeUndefined();
	});
});
