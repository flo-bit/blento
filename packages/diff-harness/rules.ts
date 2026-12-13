/**
 * What may differ between two renders and why. Two sources only:
 *
 * - **Decided differences** between blento.app and atmo.page (below). They apply when the old side
 *   is blento.app or the blento.app archive, and are split into content and visual ones.
 * - **Accepted changes** (`accepted-changes.json`): deliberate visual changes, one rule per change.
 *   They apply in every mode.
 *
 * Live data (cards that load at view time) and index lag (the two indexes hold other record
 * versions) are not differences of the renderer; they are labelled, not hidden.
 */
import { readFileSync } from 'node:fs';
import { PROPS } from './capture.ts';
import { listRecords, type ListedRecord } from './sites-sample.ts';

export type Kind = 'regression' | 'index' | 'expected' | 'accepted' | 'live';
export type Layer = 'content' | 'visual';
export interface Finding {
	layer: Layer;
	kind: Kind;
	view: string;
	what: string;
	card?: string;
	type?: string;
	reason?: string;
}

// --- Decided differences (blento.app → atmo.page) -----------------------------------------------

/** Card types blento.app still registers (`AllCardDefinitions` on blento-stable). */
const OLD_REGISTERED = new Set(
	(
		'guestbook button image video text link bigsocial updatedBlentos youtubeVideo blueskyPost latestPost ' +
		'blueskyFeed latestLivestream livestreamEmbed baserow-form mapLocation atprotocollections section ' +
		'blueskyMedia dino-game blueskyProfile githubProfile tetris fluid-text gif recentPopfeedReviews ' +
		'recentTealFMPlays recentRockskyPlays derakkumaProfile derakkumaCircle recentDerakkumaPlays ' +
		'derakkumaBests grain-gallery publicationList rssFeed statusphere event upcomingEvents upcomingRsvps ' +
		'vcard draw timer clock countdown spotify-list-embed apple-music-embed soundcloud-embed ' +
		'bandcamp-embed friends githubContributors producthunt kickstarter npmxLikes npmxLikesLeaderboard ' +
		'lastfmRecentTracks lastfmTopTracks lastfmTopAlbums lastfmProfile listenbrainzRecentListens ' +
		'listenbrainzTopArtists listenbrainzTopAlbums listenbrainzTopSongs listenbrainzNowPlaying plyr-fm ' +
		'plyr-fm-collection margin sembleCollection germDM kichRecipe kichRecipeCollection kichCookingLog ' +
		'secretImage rpgActor buttondown bufoStatus skyboard roomy-chat'
	).split(' ')
);
/** Decided: these become link cards (Last.fm, retired and removed types). */
const BECOME_LINKS: Record<string, string> = {
	lastfmProfile: 'Last.fm → link card',
	lastfmRecentTracks: 'Last.fm → link card',
	lastfmTopAlbums: 'Last.fm → link card',
	lastfmTopTracks: 'Last.fm → link card',
	'roomy-chat': 'removed type → link card'
};
for (const type of (
	'blueskyProfile kichRecipe kichRecipeCollection kichCookingLog listenbrainzTopAlbums ' +
	'listenbrainzTopArtists listenbrainzTopSongs npmxLikesLeaderboard producthunt baserow-form ' +
	'buttondown skyboard kickstarter derakkumaBests derakkumaCircle derakkumaProfile ' +
	'recentDerakkumaPlays updatedBlentos'
).split(' ')) {
	BECOME_LINKS[type] = 'retired type → link card';
}
/** Cards whose content comes from elsewhere at view time and changes between two loads. */
export const LIVE = new Set(
	(
		'blueskyFeed latestPost clock countdown timer recentTealFMPlays recentRockskyPlays ' +
		'listenbrainzNowPlaying listenbrainzRecentListens recentPopfeedReviews margin npmxLikes ' +
		'statusphere bufoStatus guestbook upcomingEvents upcomingRsvps latestLivestream livestreamEmbed ' +
		'blueskyMedia publicationList githubProfile githubContributors atprotocollections ' +
		'sembleCollection rpgActor blueskyPost event gif grain-gallery rssFeed'
	).split(' ')
);

/** A live card that shows an error or an empty state only in the new render is not live data. */
const ERROR_TEXT = /\b(error|failed|could not|couldn't|unable|not found|no posts|nothing here)\b/i;
export const newError = (before: string, after: string) =>
	(ERROR_TEXT.test(after) && !ERROR_TEXT.test(before)) || (!!before && !after);

export interface CardRecord {
	type: string;
	data: Record<string, unknown>;
	page?: string;
	section?: string;
}

/** The decided change of a card's content (what it shows, where it links), if any. */
export function contentChangeFor(card: CardRecord | undefined): string | undefined {
	if (!card) return undefined;
	if (BECOME_LINKS[card.type]) return BECOME_LINKS[card.type];
	if (!OLD_REGISTERED.has(card.type))
		return `unregistered type ${card.type} → link card, or an empty card in its cell`;
	if (card.type === 'germDM') return 'Germ card without the declaration check';
	if (card.type === 'draw') return 'drawing as <img> instead of inline SVG';
	if (card.type === 'button' && String(card.data.href ?? '').startsWith('#'))
		return '`#…` button href';
	if (card.type === 'statusphere' && card.data.mode !== 'statusphere' && !card.data.emoji)
		return 'status card without an emoji';
	return undefined;
}
/** The decided change of a card's look, if any (every content change changes the look too). */
export function visualChangeFor(card: CardRecord | undefined): string | undefined {
	if (!card) return undefined;
	if (card.type === 'githubContributors' && card.data.shape) return 'contributors avatar shape';
	return contentChangeFor(card);
}
/** The decided reason a card is gone, if any. */
export function droppedFor(card: CardRecord | undefined, records: Records): string | undefined {
	if (!card) return undefined;
	if (card.type === 'secretImage') return 'secret images are gone';
	if (card.type === 'friends' && !(card.data.friends as unknown[] | undefined)?.length)
		return 'empty friends card dropped';
	if (card.type === 'rssFeed' && !card.data.href) return 'RSS card without a feed dropped';
	if (card.section && records.heroSections.has(card.section)) return 'hero section gone';
	return undefined;
}

export const SHIFTED = 'moved because a card above is gone or resized';
export const TIED = 'tied cells: blento.app orders them by index time, atmo.page by record key';

const BASES = new Set('gray zinc neutral stone slate mist mauve olive taupe sand sage'.split(' '));
const ACCENTS = new Set(
	'red orange amber yellow lime green emerald teal cyan sky blue indigo violet purple fuchsia pink rose'.split(
		' '
	)
);
const isPalette = (word: string) =>
	BASES.has(word) || ACCENTS.has(word) || /^#[0-9a-f]{6}$/i.test(word);

/**
 * True when two `<html>` class lists differ only in palette classes: the legacy accent and base
 * names (any order) before, at most a base name after (#380 themes).
 */
export function paletteOnly(before: string, after: string): boolean {
	const words = (text: string) => text.split(/\s+/).filter(Boolean);
	const rest = (list: string[]) =>
		list
			.filter((word) => !isPalette(word))
			.sort()
			.join(' ');
	const [a, b] = [words(before), words(after)];
	return (
		rest(a) === rest(b) && a.some(isPalette) && b.filter(isPalette).every((word) => BASES.has(word))
	);
}

// --- Site records ---------------------------------------------------------------------------------

export interface Records {
	cards: Map<string, CardRecord>;
	heroSections: Set<string>;
	/** Cards the new side's index holds in another version (or not at all). */
	stale: Set<string>;
	/** The site's page.atmo records differ between the two indexes. */
	siteStale: boolean;
	/** The profile records (avatar, name, description) differ between the two indexes. */
	profileStale: boolean;
	/** Grid sections of the main page without cards. */
	emptyGrids: number;
	/** Cards whose cells overlap in the records (their order on blento.app is index time). */
	tied: Set<string>;
}

export interface RawRecords {
	cards: ListedRecord[];
	sections: ListedRecord[];
	atmo?: ListedRecord[];
	/** CIDs of the profile records the index holds (`app.blento.getProfile`). */
	profiles?: string[];
}

/** The profile records (Bluesky profile, publication…) an origin's index holds for a DID. */
async function profileCids(origin: string, did: string): Promise<string[] | undefined> {
	const url = new URL(`${origin}/xrpc/app.blento.getProfile`);
	url.searchParams.set('actor', did);
	const response = await fetch(url, { headers: { 'user-agent': 'blento-live-parity' } });
	if (!response.ok) return undefined;
	const data = (await response.json()) as { profiles?: { uri: string; cid: string }[] };
	return (data.profiles ?? []).map((profile) => `${profile.uri}:${profile.cid}`).sort();
}

export async function fetchRecords(origin: string, did: string): Promise<RawRecords> {
	const [cards, sections, site, pages, profiles] = await Promise.all([
		listRecords(origin, did, 'app.blento.card'),
		listRecords(origin, did, 'app.blento.section').catch(() => []),
		listRecords(origin, did, 'app.blento.atmoSite').catch(() => []),
		listRecords(origin, did, 'app.blento.atmoPage').catch(() => []),
		profileCids(origin, did).catch(() => undefined)
	]);
	return { cards, sections, atmo: [...site, ...pages], profiles };
}

/**
 * The site's legacy records (`base`, from the old side or the archive) and which of them the new
 * side's index holds in another version: differences there are index lag, not rendering.
 */
export function siteRecords(base: RawRecords, other: RawRecords | undefined): Records {
	const { cards, sections } = base;
	const stale = new Set<string>();
	let siteStale = false;
	const profileStale =
		!!base.profiles && !!other?.profiles && base.profiles.join() !== other.profiles.join();
	if (other) {
		const newCids = new Map(other.cards.map((record) => [record.rkey, record.cid]));
		const oldRkeys = new Set(cards.map((record) => record.rkey));
		for (const record of cards) {
			if (newCids.get(record.rkey) !== record.cid)
				stale.add(String(record.value.id ?? record.rkey));
		}
		for (const record of other.cards) {
			if (!oldRkeys.has(record.rkey)) stale.add(String(record.value.id ?? record.rkey));
		}
		if (base.atmo && other.atmo) {
			const key = (list: ListedRecord[]) =>
				list
					.map((record) => `${record.rkey}:${record.cid}`)
					.sort()
					.join(',');
			siteStale = key(base.atmo) !== key(other.atmo);
		}
	}
	const byId = new Map<string, CardRecord>();
	for (const { rkey, value } of cards) {
		byId.set(String(value.id ?? rkey), {
			type: String(value.cardType),
			data: (value.cardData ?? {}) as Record<string, unknown>,
			page: value.page as string | undefined,
			section: value.sectionId as string | undefined
		});
	}
	// Native clocks also tick. Only inspect the home page: leaf IDs are page-local.
	const home = base.atmo?.find(({ value }) => value.$type === 'page.atmo.site')?.value.home;
	const page = base.atmo?.find(
		({ rkey, value }) =>
			value.$type === 'page.atmo.page' &&
			typeof home === 'string' &&
			home.endsWith(`/page.atmo.page/${rkey}`)
	)?.value;
	if (Array.isArray(page?.sections)) {
		for (const section of page.sections) {
			if (!Array.isArray(section?.children)) continue;
			for (const leaf of section.children) {
				if (leaf?.content?.$type === 'page.atmo.card#clock' && typeof leaf.id === 'string')
					byId.set(leaf.id, { type: 'clock', data: { ...leaf.content, label: leaf.label } });
			}
		}
	}
	const heroSections = new Set(
		sections
			.filter((section) => section.value.sectionType === 'hero')
			.map((section) => section.rkey)
	);
	// Grid sections without cards on the main page: atmo.page does not draw them (decided).
	const filled = new Set(cards.map((record) => String(record.value.sectionId ?? '')));
	const emptyGrids = sections.filter(
		(section) =>
			(section.value.sectionType ?? 'grid') === 'grid' &&
			(section.value.page ?? 'blento.self') === 'blento.self' &&
			!filled.has(section.rkey)
	).length;
	// Cards whose cells overlap in the records: blento.app orders them by its index's write time,
	// which atmo.page's index cannot reproduce (decided: ascending record key).
	const tied = new Set<string>();
	const cell = (value: Record<string, unknown>, mobile: boolean) => {
		const scale = value.version ? 1 : 2;
		const n = (key: string) => (Number(value[key]) || 0) * scale;
		return mobile
			? [n('mobileX'), n('mobileY'), n('mobileW'), n('mobileH')]
			: [n('x'), n('y'), n('w'), n('h')];
	};
	const overlap = (a: number[], b: number[]) =>
		a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
	for (let i = 0; i < cards.length; i++) {
		for (let j = i + 1; j < cards.length; j++) {
			const [a, b] = [cards[i].value, cards[j].value];
			if (a.page !== b.page || a.sectionId !== b.sectionId) continue;
			if (overlap(cell(a, false), cell(b, false)) || overlap(cell(a, true), cell(b, true))) {
				tied.add(String(a.id ?? cards[i].rkey));
				tied.add(String(b.id ?? cards[j].rkey));
			}
		}
	}
	return { cards: byId, heroSections, stale, siteStale, profileStale, emptyGrids, tied };
}

/**
 * Regressions explained by the two indexes holding different records become `index`: findings on
 * the stale cards themselves, page-level layout, and moves of cards below a stale card (`tops`:
 * each card's top on the old side). Order and grouping leave stale cards out already.
 */
export function blameIndex(findings: Finding[], records: Records, tops?: Record<string, number>) {
	if (records.profileStale) {
		for (const finding of findings) {
			if (finding.kind !== 'regression') continue;
			if (/^(profile|title|pixels: .* outside the cards|page height)/.test(finding.what)) {
				finding.kind = 'index';
				finding.reason = 'the two indexes hold different profile records (avatar, name, bio)';
			}
		}
	}
	if (!records.stale.size && !records.siteStale) return;
	// page.atmo: the whole page is one record, so another version explains anything on it.
	if (records.siteStale) {
		for (const finding of findings) {
			if (finding.kind !== 'regression') continue;
			finding.kind = 'index';
			finding.reason = "the new side's index holds other page.atmo records for this site";
		}
		return;
	}
	const reason = `the new side's index has ${records.stale.size} cards in another version`;
	// Cards below a stale card may move with it (it may have another size or place).
	const staleTop = Math.min(
		...[...records.stale].map((id) => tops?.[id] ?? Infinity),
		...(tops ? [] : [-Infinity])
	);
	for (const finding of findings) {
		if (finding.kind !== 'regression') continue;
		const stale = !!finding.card && records.stale.has(finding.card);
		// Without a card: page height and pixels outside the cards follow any card's size.
		const layout = !finding.card && /^(page height|pixels: )/.test(finding.what);
		const below =
			!!finding.card &&
			/^(rect |pixels: )/.test(finding.what) &&
			(tops?.[finding.card] ?? -Infinity) >= staleTop;
		if (stale || layout || below) {
			finding.kind = 'index';
			finding.reason = reason;
		}
	}
}

// --- Accepted changes -------------------------------------------------------------------------------

/** What a rule may change: computed style properties, plus these. */
export const RULE_PROPERTIES = [
	...PROPS,
	'tag',
	'size',
	/** A card's position and size on the page. */
	'rect',
	/** The page's height. */
	'height',
	/** Pixels of the matched elements (where they were and where they are). */
	'pixels',
	/** Matched elements may appear, disappear or move in the element list. */
	'presence',
	/** `<html>` classes (selector `html`). */
	'class',
	'*'
];

export interface AcceptedChange {
	/** Short, unique: shown in reports. */
	id: string;
	/** The PR that makes the change: a number or a URL. */
	pr: number | string;
	why: string;
	/** CSS selector of the changed elements, evaluated on both renders. */
	selector?: string;
	/** Legacy card types whose cards may change (`link`, `image`, …). */
	cardTypes?: string[];
	properties: string[];
	/** `*` or handles/DIDs. */
	sites: '*' | string[];
	/** `desktop-light`, `phone-dark`, …; all when absent. */
	views?: string[];
}

export function loadAccepted(file: string): AcceptedChange[] {
	const data = JSON.parse(readFileSync(file, 'utf8')) as { changes: AcceptedChange[] };
	const ids = new Set<string>();
	for (const change of data.changes) {
		const where = `accepted change "${change.id}"`;
		if (!change.id || ids.has(change.id)) throw new Error(`${where}: missing or duplicate id`);
		ids.add(change.id);
		if (!change.pr || !change.why) throw new Error(`${where}: needs "pr" and "why"`);
		if (!change.selector && !change.cardTypes?.length)
			throw new Error(`${where}: needs a "selector" or "cardTypes"`);
		if (!change.properties?.length) throw new Error(`${where}: needs "properties"`);
		for (const property of change.properties)
			if (!RULE_PROPERTIES.includes(property))
				throw new Error(`${where}: unknown property "${property}"`);
		if (change.sites !== '*' && !Array.isArray(change.sites))
			throw new Error(`${where}: "sites" is "*" or a list`);
		if (change.properties.includes('*') && change.sites === '*')
			throw new Error(`${where}: properties "*" on every site accepts anything; narrow one`);
	}
	return data.changes;
}

/** The rules that apply to one site and view. */
export function rulesFor(
	rules: AcceptedChange[],
	site: { handle?: string; did: string },
	view: string
): AcceptedChange[] {
	return rules.filter(
		(rule) =>
			(rule.sites === '*' ||
				rule.sites.includes(site.did) ||
				(!!site.handle && rule.sites.includes(site.handle))) &&
			(!rule.views || rule.views.includes(view))
	);
}

export const allows = (rule: AcceptedChange, property: string) =>
	rule.properties.includes('*') || rule.properties.includes(property);
