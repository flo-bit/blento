import type { PronounsRecord } from '#lib/types.ts';

/**
 * The `app.nearhorizon.actor.pronouns` record to write, or null when there is nothing to write:
 * no pronoun sets, or the same record as when it was loaded or last saved (`saved`, its JSON).
 */
export function pronounsToWrite(
	record: PronounsRecord | undefined,
	saved: string | undefined,
	now: string
): Record<string, unknown> | null {
	const existing = record?.value;
	if (!existing?.sets?.length) return null;
	if (JSON.stringify(record) === saved) return null;
	return {
		$type: 'app.nearhorizon.actor.pronouns',
		sets: existing.sets,
		displayMode: existing.displayMode ?? 'all',
		createdAt: existing.createdAt ?? now,
		...(existing.createdAt ? { updatedAt: now } : {})
	};
}
