/**
 * The draft of a text edited in place. While the owner's text differs from the stored value it
 * stays exactly as typed, whatever arrives meanwhile (import metadata, another tab's draft);
 * a rejected commit keeps it with the reason. Only a successful commit or Escape ends it.
 */
export interface FieldDraft {
	/** The owner's text, while it differs from what is stored. */
	dirty: string | null;
	error: string;
}
export const idle: FieldDraft = { dirty: null, error: '' };

/** What the field shows. */
export const shown = (draft: FieldDraft, value: string) => draft.dirty ?? value;

export const typed = (text: string, value: string): FieldDraft => ({
	dirty: text === value ? null : text,
	error: ''
});

/** Stores the draft through `change`, which returns why it can't (or nothing when stored). */
export function commit(
	draft: FieldDraft,
	change: (text: string) => string | void
): { draft: FieldDraft; ok: boolean } {
	if (draft.dirty === null) return { draft: idle, ok: true };
	const problem = change(draft.dirty);
	return problem ? { draft: { ...draft, error: problem }, ok: false } : { draft: idle, ok: true };
}
