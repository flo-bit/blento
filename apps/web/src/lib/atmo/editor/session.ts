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
