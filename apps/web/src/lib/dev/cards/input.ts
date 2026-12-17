/**
 * A pasted address as an example of the card on screen, through the editor's own URL matching
 * (`registry.fromUrl`) only: nothing is fetched here, and the card's loaders read it as a page would.
 */
import { registry } from '#lib/page-editor/registry.ts';
import type { Entry } from '#lib/gallery/catalog.ts';
import type { Example } from '#lib/gallery/examples.ts';

const HANDLE = /^@?([a-z0-9-]+(\.[a-z0-9-]+)+)$/i;
const DID = /^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]+)$/i;

export function exampleFor(entry: Entry, input: string): Example | { error: string } {
	const text = input.trim();
	// An account: the owner of cards that read the owner's records.
	const account = HANDLE.exec(text)?.[1] ?? (DID.test(text) ? text : undefined);
	if (account) {
		const base = entry.examples.find((example) => example.owner) ?? entry.examples[0];
		if (!base?.owner) return { error: `${entry.name} does not read an account.` };
		return {
			...base,
			id: 'pasted',
			name: account,
			saved: undefined,
			owner: account.startsWith('did:')
				? { did: account, handle: account }
				: { did: '', handle: account.toLowerCase() }
		};
	}
	// An AT URI of a post on Bluesky's site, so the editor's matching applies.
	const at = /^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/.exec(text);
	const href = at ? `https://bsky.app/profile/${at[1]}/post/${at[2]}` : text;
	if (!URL.canParse(href)) return { error: 'Not a link, handle or AT URI.' };
	const found = registry.fromUrl(new URL(href));
	if (!found || (found.type as { cardType?: string }).cardType !== entry.cardType)
		return { error: `That address does not make a ${entry.name} card.` };
	return { id: 'pasted', name: text, settings: found.settings as Record<string, unknown> };
}
