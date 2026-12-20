/**
 * A pasted link, handle or AT URI as an example of the card on screen. Links and AT URIs go
 * through the editor's own URL matching (`registry.fromUrl`), so the card points at what was
 * pasted. A handle or DID is the page owner, for cards that read the owner's records. Nothing is
 * fetched here; `live` says whether the card's loaders read it in the browser.
 */
import { registry } from '#lib/page-editor/registry.ts';
import type { Entry } from '#lib/gallery/catalog.ts';
import type { Example } from '#lib/gallery/examples.ts';

const HANDLE = /^@?([a-z0-9-]+(\.[a-z0-9-]+)+)$/i;
const DID = /^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]+)$/i;
const AT_ACTIVITY = /^at:\/\/([^/]+)\/space\.for-my\.activity\/[a-z0-9]{1,32}$/i;

/** Cards that read the page owner's own records: an account is all they need. */
export const OWNER_CARDS = new Set([
	'latestPost',
	'pinnedPost',
	'blueskyFeed',
	'recentTealFMPlays',
	'recentRockskyPlays',
	'recentPopfeedReviews',
	'npmxLikes',
	'publicationList',
	'upcomingEvents',
	'atprotocollections',
	'bufoStatus',
	'rpgActor',
	'atmochiPet',
	'latestLivestream',
	'margin',
	'forMyActivity',
	'forMyWeek'
]);

export type Pasted =
	| { kind: 'example'; example: Example }
	/** A handle: the caller resolves it to a DID before it is an owner. */
	| { kind: 'handle'; handle: string; example: Example }
	| { kind: 'error'; error: string };

/** An AT URI as the web address the editor's URL matching knows. */
function webAddress(text: string): string {
	const at = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(text);
	if (!at) return text;
	const [, repo, collection, rkey] = at;
	if (collection === 'app.bsky.feed.post') return `https://bsky.app/profile/${repo}/post/${rkey}`;
	if (collection === 'community.lexicon.calendar.event')
		return `https://atmo.rsvp/p/${repo}/e/${rkey}`;
	if (collection === 'social.grain.gallery')
		return `https://grain.social/profile/${repo}/gallery/${rkey}`;
	return text;
}

export function readPasted(entry: Entry, input: string): Pasted {
	const text = input.trim();
	const base = entry.examples[0];
	const account = HANDLE.exec(text)?.[1] ?? (DID.test(text) ? text : undefined);
	if (account && !text.includes('/')) {
		if (!OWNER_CARDS.has(entry.id))
			return {
				kind: 'error',
				error: `${entry.name} shows a link, not an account. Paste its address.`
			};
		const example: Example = {
			id: 'pasted',
			name: account,
			settings: base?.settings ?? {},
			live: true
		};
		if (account.startsWith('did:'))
			return { kind: 'example', example: { ...example, owner: { did: account, handle: account } } };
		return { kind: 'handle', handle: account.toLowerCase(), example };
	}
	// An activity has no web address of its own: the card keeps the AT URI, read from its owner.
	const activity = AT_ACTIVITY.exec(text);
	if (activity && entry.cardType === 'forMyActivity' && DID.test(activity[1]))
		return {
			kind: 'example',
			example: {
				id: 'pasted',
				name: text,
				settings: { uri: text },
				live: true,
				owner: { did: activity[1], handle: activity[1] }
			}
		};
	const href = webAddress(text);
	if (!URL.canParse(href) || !/^https?:/.test(href))
		return { kind: 'error', error: 'Not a link, handle or AT URI.' };
	const found = registry.fromUrl(new URL(href));
	const cardType = (found?.type as { cardType?: string } | undefined)?.cardType;
	if (!found || cardType !== entry.cardType)
		return { kind: 'error', error: `That address does not make a ${entry.name} card.` };
	return {
		kind: 'example',
		example: {
			id: 'pasted',
			name: text,
			settings: found.settings as Record<string, unknown>,
			// Read from its own source; the owner is whoever the address names.
			live: true
		}
	};
}
