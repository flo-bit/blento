import { describe, expect, it } from 'vitest';
import { pronounsToWrite } from './pronouns';

const now = '2026-12-07T10:00:00.000Z';
const loaded = {
	value: { sets: [{ forms: ['she', 'her'] }], createdAt: '2026-01-01T00:00:00.000Z' }
};

describe('pronounsToWrite', () => {
	it('skips an unchanged record', () => {
		expect(pronounsToWrite(loaded, JSON.stringify(loaded), now)).toBeNull();
	});
	it('skips a record without sets', () => {
		expect(pronounsToWrite({ value: { sets: [] } }, undefined, now)).toBeNull();
		expect(pronounsToWrite(undefined, undefined, now)).toBeNull();
	});
	it('writes a changed record, keeping createdAt and setting updatedAt', () => {
		const edited = { value: { ...loaded.value, sets: [{ forms: ['they', 'them'] }] } };
		expect(pronounsToWrite(edited, JSON.stringify(loaded), now)).toEqual({
			$type: 'app.nearhorizon.actor.pronouns',
			sets: [{ forms: ['they', 'them'] }],
			displayMode: 'all',
			createdAt: '2026-01-01T00:00:00.000Z',
			updatedAt: now
		});
	});
	it('writes a new record with createdAt only', () => {
		const added = { value: { sets: [{ forms: ['he', 'him'] }] } };
		expect(pronounsToWrite(added, undefined, now)).toEqual({
			$type: 'app.nearhorizon.actor.pronouns',
			sets: [{ forms: ['he', 'him'] }],
			displayMode: 'all',
			createdAt: now
		});
	});
});
