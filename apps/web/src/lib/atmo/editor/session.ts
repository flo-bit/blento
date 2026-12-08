import type { Item, PronounsRecord } from '#lib/types.ts';

/**
 * What outlives one page's editor while the site editor switches between pages
 * (`SiteEditor.svelte`): the document as last saved, the pronouns, and cards that are not nodes
 * yet (an image whose file is still to upload), by page record key.
 */
export interface EditorSession {
	saved?: string;
	savedPronouns?: string;
	pronounsRecord?: PronounsRecord;
	pending: Record<string, Item[]>;
}

/** What a save would write, to tell whether anything changed: every page, the site, the tasks. */
export const snapshotOf = (doc: {
	site: { value: unknown };
	pages: { value: unknown }[];
	todo: unknown;
	deleted?: unknown;
}) =>
	JSON.stringify([doc.site.value, doc.pages.map((entry) => entry.value), doc.todo, doc.deleted]);
