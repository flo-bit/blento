import { describe, expect, it } from 'vitest';
import { commit, idle, shown, typed } from './field.ts';

describe('in-place field draft', () => {
	it('keeps typed text when the stored value changes meanwhile (import metadata)', () => {
		let draft = typed('My Atlas', 'atlas.example');
		// Metadata arrives and the store renames the project before blur.
		expect(shown(draft, 'Atlas from the web')).toBe('My Atlas');
		const stored: string[] = [];
		const result = commit(draft, (text) => void stored.push(text));
		expect(stored).toEqual(['My Atlas']);
		expect(result).toEqual({ draft: idle, ok: true });
		draft = result.draft;
		expect(shown(draft, 'My Atlas')).toBe('My Atlas');
	});

	it('keeps rejected text with the reason until fixed or cancelled', () => {
		const long = 'x'.repeat(101);
		const reject = (text: string) => (text.length > 100 ? 'Up to 100 characters.' : undefined);
		const rejected = commit(typed(long, 'Atlas'), reject);
		expect(rejected.ok).toBe(false);
		expect(rejected.draft).toEqual({ dirty: long, error: 'Up to 100 characters.' });
		expect(shown(rejected.draft, 'Atlas')).toBe(long);
		// Typing again clears the message; a valid commit ends the draft.
		const fixed = typed('Atlas 2', 'Atlas');
		expect(fixed.error).toBe('');
		expect(commit(fixed, reject)).toEqual({ draft: idle, ok: true });
		// Escape: the stored text again.
		expect(shown(idle, 'Atlas')).toBe('Atlas');
	});

	it('typing back to the stored text is not a change', () => {
		expect(typed('Atlas', 'Atlas')).toEqual(idle);
		let calls = 0;
		expect(commit(idle, () => void calls++).ok).toBe(true);
		expect(calls).toBe(0);
	});
});
