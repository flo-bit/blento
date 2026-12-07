/**
 * Live parity check: every site in `live-parity-sites.json` on blento.app (old) against atmo.page
 * (new, converted on read), in Chromium at 1440 and 390 px, light and dark. Compares the
 * position, text and computed styles of every card and the profile, plus a pixel diff of the full
 * page, and sorts each difference into regression, expected (decided) or live data.
 *
 *   pnpm --filter @blento/diff-harness live-parity            # everything
 *   pnpm --filter @blento/diff-harness live-parity --fast     # 1440 px light only
 *   … --sites flo-bit.dev,jyc.dev   … --limit 10   … --out <dir>
 *   … --old https://blento.app --new https://atmo.page
 *
 * Writes `<out>/results.json`, `<out>/report.md` and, for each site with a regression or a pixel
 * difference beyond tolerance, old/new/diff screenshots in `<out>/shots/`. GET page loads and
 * public XRPC reads only; two pages at a time, a pause between sites.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Browser, type Page } from 'playwright';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

// --- Options --------------------------------------------------------------------------------------

const args = process.argv.slice(2);
const flag = (name: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args[index + 1] : undefined;
};
const OLD = flag('old') ?? 'https://blento.app';
const NEW = flag('new') ?? 'https://atmo.page';
const FAST = args.includes('--fast');
const PAUSE_MS = Number(flag('pause') ?? 1000);
const LIMIT = Number(flag('limit') ?? Infinity);
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const OUT =
	flag('out') ??
	new URL(`./live-parity-runs/${stamp}${FAST ? '-fast' : ''}`, import.meta.url).pathname;
/** A card differs in pixels when more than this share of its area differs. */
const CARD_TOLERANCE = 0.005;
/** The page outside the cards (profile, background) may differ by this share of its area. */
const PAGE_TOLERANCE = 0.001;
/** Screenshots are cut at this height; the DOM comparison still covers the whole page. */
const MAX_SHOT_HEIGHT = 12000;

interface Site {
	did: string;
	handle?: string;
	reasons: string[];
}
const allSites: Site[] = JSON.parse(
	readFileSync(new URL('./live-parity-sites.json', import.meta.url), 'utf8')
).sites;
const wanted = flag('sites')
	?.split(',')
	.map((site) => site.trim());
const sites = (
	wanted
		? wanted.map(
				(key) =>
					allSites.find((site) => site.handle === key || site.did === key) ?? {
						did: key,
						handle: key.startsWith('did:') ? undefined : key,
						reasons: ['given on the command line']
					}
			)
		: allSites
).slice(0, LIMIT);

const VIEWS = FAST
	? [{ name: 'desktop', width: 1440, height: 900, schemes: ['light'] as const }]
	: [
			{ name: 'desktop', width: 1440, height: 900, schemes: ['light', 'dark'] as const },
			{ name: 'phone', width: 390, height: 844, schemes: ['light', 'dark'] as const }
		];

// --- What is expected --------------------------------------------------------------------------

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
const LIVE = new Set(
	(
		'blueskyFeed latestPost clock countdown timer recentTealFMPlays recentRockskyPlays ' +
		'listenbrainzNowPlaying listenbrainzRecentListens recentPopfeedReviews margin npmxLikes ' +
		'statusphere bufoStatus guestbook upcomingEvents upcomingRsvps latestLivestream livestreamEmbed ' +
		'blueskyMedia publicationList githubProfile githubContributors atprotocollections ' +
		'sembleCollection rpgActor friends blueskyPost event gif grain-gallery rssFeed'
	).split(' ')
);

/** A live card that shows an error or an empty state only in the new render is not live data. */
const ERROR_TEXT = /\b(error|failed|could not|couldn't|unable|not found|no posts|nothing here)\b/i;
const newError = (before: string, after: string) =>
	(ERROR_TEXT.test(after) && !ERROR_TEXT.test(before)) || (!!before && !after);

interface CardRecord {
	type: string;
	data: Record<string, unknown>;
	page?: string;
	section?: string;
}

/** The decided difference a card of this kind may show, if any. */
function expectedFor(card: CardRecord | undefined): string | undefined {
	if (!card) return undefined;
	if (BECOME_LINKS[card.type]) return BECOME_LINKS[card.type];
	if (!OLD_REGISTERED.has(card.type))
		return `unregistered type ${card.type} → link card, or an empty card in its cell`;
	if (card.type === 'germDM') return 'Germ card without the declaration check';
	if (card.type === 'draw') return 'drawing as <img> instead of inline SVG';
	if (card.type === 'githubContributors' && card.data.shape) return 'contributors avatar shape';
	if (card.type === 'button' && String(card.data.href ?? '').startsWith('#'))
		return '`#…` button href';
	if (card.type === 'statusphere' && card.data.mode !== 'statusphere' && !card.data.emoji)
		return 'status card without an emoji';
	return undefined;
}
/** The decided reason a card is gone, if any. */
function droppedFor(card: CardRecord | undefined, heroSections: Set<string>): string | undefined {
	if (!card) return undefined;
	if (card.type === 'secretImage') return 'secret images are gone';
	if (card.type === 'friends' && !(card.data.friends as unknown[] | undefined)?.length)
		return 'empty friends card dropped';
	if (card.type === 'rssFeed' && !card.data.href) return 'RSS card without a feed dropped';
	if (card.section && heroSections.has(card.section)) return 'hero section gone';
	return undefined;
}

// --- Site records (public XRPC on the old origin) ---------------------------------------------------

async function listRecords(origin: string, actor: string, collection: string) {
	const records: { rkey: string; cid: string; value: Record<string, unknown> }[] = [];
	let cursor: string | undefined;
	for (let request = 0; request < 20; request++) {
		const url = new URL(`${origin}/xrpc/${collection}.listRecords`);
		url.searchParams.set('actor', actor);
		url.searchParams.set('limit', '100');
		if (cursor) url.searchParams.set('cursor', cursor);
		const response = await fetch(url, { headers: { 'user-agent': 'blento-live-parity' } });
		if (!response.ok) throw new Error(`${collection}.listRecords ${response.status}`);
		const data = (await response.json()) as {
			records: { rkey: string; cid: string; value: Record<string, unknown> }[];
			cursor?: string;
		};
		records.push(...data.records);
		cursor = data.cursor;
		if (!cursor || !data.records.length) break;
	}
	return records;
}

/**
 * The site's legacy records from the old origin's index, and which cards the new origin's index
 * has in another version (or not at all): differences there are index lag, not rendering.
 */
async function siteRecords(did: string) {
	const [cards, sections, newCards] = await Promise.all([
		listRecords(OLD, did, 'app.blento.card'),
		listRecords(OLD, did, 'app.blento.section'),
		listRecords(NEW, did, 'app.blento.card').catch(() => undefined)
	]);
	const stale = new Set<string>();
	if (newCards) {
		const newCids = new Map(newCards.map((record) => [record.rkey, record.cid]));
		const oldRkeys = new Set(cards.map((record) => record.rkey));
		for (const record of cards) {
			if (newCids.get(record.rkey) !== record.cid)
				stale.add(String(record.value.id ?? record.rkey));
		}
		for (const record of newCards) {
			if (!oldRkeys.has(record.rkey)) stale.add(String(record.value.id ?? record.rkey));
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
	return { cards: byId, heroSections, stale, emptyGrids, tied };
}

// --- Capture -------------------------------------------------------------------------------------

const PROPS = [
	'display',
	'position',
	'color',
	'background-color',
	'font-family',
	'font-size',
	'font-weight',
	'line-height',
	'text-align',
	'border-radius',
	'border-top-width',
	'border-top-color',
	'box-shadow',
	'opacity',
	'padding-top',
	'padding-left',
	'overflow-x',
	'object-fit',
	'rotate'
];

interface CardSnap {
	rect: number[];
	text: string;
	elements: string[];
}
interface Snapshot {
	status: number;
	title: string;
	height: number;
	empty: boolean;
	cards: Record<string, CardSnap>;
	profile: string[];
	htmlClass: string;
	body: string;
	errors: string[];
}

async function snapshot(page: Page): Promise<Omit<Snapshot, 'status' | 'errors'>> {
	return page.evaluate((props) => {
		const describe = (el: Element) => {
			const style = getComputedStyle(el);
			const rect = el.getBoundingClientRect();
			return [
				el.tagName.toLowerCase(),
				`${Math.round(rect.width)}x${Math.round(rect.height)}`,
				...props.map((prop) => style.getPropertyValue(prop))
			].join('|');
		};
		const cards: Record<string, { rect: number[]; text: string; elements: string[] }> = {};
		for (const card of document.querySelectorAll<HTMLElement>('.card[id]')) {
			const rect = card.getBoundingClientRect();
			cards[card.id] = {
				rect: [rect.x, rect.y + scrollY, rect.width, rect.height].map(Math.round),
				text: (card.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 300),
				elements: [card, ...card.querySelectorAll('*')]
					.filter((el) => !el.closest('svg') || el.tagName === 'svg')
					.map(describe)
			};
		}
		const profile = document.querySelector('div:has(> div > div.text-4xl.font-bold)');
		return {
			title: document.title,
			height: document.documentElement.scrollHeight,
			empty: /No blento yet/i.test(document.body.innerText),
			cards,
			profile: profile ? [profile, ...profile.querySelectorAll('*')].map(describe) : [],
			htmlClass: [...document.documentElement.classList].sort().join(' '),
			body: describe(document.body)
		};
	}, PROPS);
}

/** Loads a page and lets it settle: network idle, every image scrolled into view and loaded. */
async function load(page: Page, url: string): Promise<number> {
	const response = await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
	await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
	await page.addStyleTag({
		content:
			'*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' +
			'video,canvas,iframe,.maplibregl-map{visibility:hidden!important}'
	});
	await page.evaluate(async () => {
		for (let y = 0; y < document.documentElement.scrollHeight; y += 700) {
			scrollTo(0, y);
			await new Promise((done) => setTimeout(done, 50));
		}
		scrollTo(0, 0);
		await Promise.race([
			Promise.all(
				[...document.images].map((image) =>
					image.complete ? undefined : new Promise((done) => (image.onload = image.onerror = done))
				)
			),
			new Promise((done) => setTimeout(done, 5000))
		]);
	});
	await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
	await page.waitForTimeout(500);
	return response?.status() ?? 0;
}

async function shoot(page: Page): Promise<Buffer> {
	for (let attempt = 0; ; attempt++) {
		try {
			await page.bringToFront();
			return await shootOnce(page);
		} catch (error) {
			if (attempt === 2) throw error;
			await page.waitForTimeout(1500);
		}
	}
}

async function shootOnce(page: Page): Promise<Buffer> {
	const height = await page.evaluate(() => document.documentElement.scrollHeight);
	const width = page.viewportSize()!.width;
	return page.screenshot({
		fullPage: true,
		clip: { x: 0, y: 0, width, height: Math.min(height, MAX_SHOT_HEIGHT) },
		timeout: 30_000
	});
}

// --- Compare ---------------------------------------------------------------------------------------

type Kind = 'regression' | 'index' | 'expected' | 'live';
interface Finding {
	kind: Kind;
	view: string;
	what: string;
	card?: string;
	type?: string;
	reason?: string;
}

const NAMES = ['tag', 'size', ...PROPS];
/** The reason given to cards (and the page) that moved because a card above them is gone. */
const SHIFTED = 'moved because a card above is gone or resized';
function detail(a: string[], b: string[]): string {
	const out: string[] = [];
	for (let index = 0; index < Math.max(a.length, b.length) && out.length < 3; index++) {
		if (a[index] === b[index]) continue;
		const left = (a[index] ?? '').split('|');
		const right = (b[index] ?? '').split('|');
		const changed = NAMES.map((name, at) =>
			left[at] === right[at] ? '' : `${name}: ${left[at] ?? '∅'} → ${right[at] ?? '∅'}`
		).filter(Boolean);
		out.push(`[${index}] ${changed.join('; ')}`);
	}
	return out.join(' / ');
}
const near = (a: number[], b: number[]) =>
	a.every((value, index) => Math.abs(value - b[index]) <= 1);

interface Records {
	cards: Map<string, CardRecord>;
	heroSections: Set<string>;
	stale: Set<string>;
	/** Grid sections of the main page without cards. */
	emptyGrids: number;
	/** Cards whose cells overlap in the records (their order on blento.app is index time). */
	tied: Set<string>;
}

const TIED = 'tied cells: blento.app orders them by index time, atmo.page by record key';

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
function paletteOnly(before: string, after: string): boolean {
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

/** Regressions explained by the two indexes holding different records become `index`. */
function blameIndex(findings: Finding[], records: Records) {
	if (!records.stale.size) return;
	for (const finding of findings) {
		if (finding.kind !== 'regression') continue;
		if (
			!finding.card ||
			records.stale.has(finding.card) ||
			finding.what.startsWith('rect ') ||
			finding.what.startsWith('page height') ||
			finding.what.startsWith('pixels: ')
		) {
			finding.kind = 'index';
			finding.reason = `atmo.page's index has ${records.stale.size} cards in another version`;
		}
	}
}

/** True when two element lists differ only in colour properties. */
const COLOUR_PROPS = new Set(['color', 'background-color', 'border-top-color']);
function onlyColours(a: string[], b: string[]): boolean {
	if (a.length !== b.length) return false;
	return a.every((line, index) => {
		const left = line.split('|');
		const right = b[index].split('|');
		return NAMES.every((name, at) => left[at] === right[at] || COLOUR_PROPS.has(name));
	});
}

function compare(view: string, before: Snapshot, after: Snapshot, records: Records): Finding[] {
	const findings: Finding[] = [];
	const push = (kind: Kind, what: string, extra: Partial<Finding> = {}) =>
		findings.push({ kind, view, what, ...extra });

	if (before.status !== 200 || after.status !== 200) {
		if (before.status !== after.status)
			push('regression', `HTTP ${before.status} → ${after.status}`);
		return findings;
	}
	// The sites whose cards have no `page`: an empty state before, the cards now (decided).
	if (before.empty && !after.empty && Object.keys(after.cards).length) {
		push('expected', `empty state → ${Object.keys(after.cards).length} cards`, {
			reason: 'pre-page cards now shown'
		});
		return findings;
	}
	const ids = new Set([...Object.keys(before.cards), ...Object.keys(after.cards)]);
	const hexAccent = /(^|\s)#[0-9a-f]{6}(\s|$)/i.test(before.htmlClass);
	const dropped: Kind[] = [];
	// An empty grid section drew its padding on blento.app; atmo.page draws nothing (decided).
	let layoutExplained = records.emptyGrids > 0;
	for (const id of ids) {
		const a = before.cards[id];
		const b = after.cards[id];
		const record = records.cards.get(id);
		const type = record?.type;
		const hero = !!record?.section && records.heroSections.has(record.section);
		const expected = hero ? 'hero section gone; card in a grid' : expectedFor(record);
		if (!b) {
			const reason = droppedFor(record, records.heroSections);
			const unsupported = /^Unsupported card type/.test(a.text);
			push(reason ? 'expected' : 'regression', `missing in new ("${a.text.slice(0, 60)}")`, {
				card: id,
				type,
				reason:
					reason ?? (unsupported ? 'unknown card type: placeholder before, nothing now' : undefined)
			});
			dropped.push(reason ? 'expected' : 'regression');
			continue;
		}
		if (!a) {
			push('regression', `only in new ("${b.text.slice(0, 60)}")`, { card: id, type });
			continue;
		}
		const kindOf = (fallback: Kind): Kind => (expected ? 'expected' : fallback);
		if (!near(a.rect, b.rect)) {
			const tie = !expected && records.tied.has(id);
			push(expected || tie ? 'expected' : 'regression', `rect ${a.rect} → ${b.rect}`, {
				card: id,
				type,
				reason: expected ?? (tie ? TIED : undefined)
			});
			if (hero || tie) layoutExplained = true;
		}
		if (a.elements[0] !== b.elements[0]) {
			push(kindOf('regression'), `surface: ${detail([a.elements[0]], [b.elements[0]])}`, {
				card: id,
				type,
				reason: expected
			});
		}
		if (a.text !== b.text) {
			push(
				kindOf(type && LIVE.has(type) && !newError(a.text, b.text) ? 'live' : 'regression'),
				`text "${a.text.slice(0, 70)}" → "${b.text.slice(0, 70)}"`,
				{ card: id, type, reason: expected }
			);
		} else if (a.elements.join('\n') !== b.elements.join('\n')) {
			const changed = a.elements.filter((line, index) => line !== b.elements[index]).length;
			// Same text, different elements in a live card with the same surface: live data
			// (images still loading, levels relative to fresh data). Otherwise a real change.
			const live = !!type && LIVE.has(type) && a.elements[0] === b.elements[0];
			// A hex accent never applied on blento.app (pink instead); only colours change.
			const accent = hexAccent && onlyColours(a.elements, b.elements);
			push(
				accent ? 'expected' : kindOf(live ? 'live' : 'regression'),
				`${a.elements.length} → ${b.elements.length} elements, ${changed} differ: ${detail(a.elements, b.elements)}`,
				{ card: id, type, reason: accent ? 'hex accent now applies' : expected }
			);
		}
	}
	// Cards that moved because a card above them is gone: they follow that card's kind.
	const shiftKind: Kind | undefined = dropped.includes('regression')
		? 'regression'
		: dropped.length || layoutExplained
			? 'expected'
			: undefined;
	if (shiftKind) {
		for (const finding of findings) {
			if (finding.kind === 'regression' && finding.what.startsWith('rect ')) {
				finding.kind = shiftKind;
				finding.reason = SHIFTED;
			}
		}
	}
	if (before.title !== after.title)
		push('regression', `title "${before.title}" → "${after.title}"`);
	if (before.htmlClass !== after.htmlClass) {
		// #380: the theme is CSS variables now, the palette classes are gone ("pink stone" →
		// "neutral"). A hex accent ("#2157a4 stone") never applied on blento.app; it does now.
		const palette = paletteOnly(before.htmlClass, after.htmlClass);
		push(
			palette ? 'expected' : 'regression',
			`html classes "${before.htmlClass}" → "${after.htmlClass}"`,
			{
				reason: palette
					? before.htmlClass.includes('#')
						? 'hex accent now applies'
						: 'theme as CSS variables, no palette classes'
					: undefined
			}
		);
	}
	// The body's size follows the page height (compared below); only its other properties count.
	const bodyProps = (body: string) =>
		body
			.split('|')
			.filter((_, at) => at !== 1)
			.join('|');
	if (bodyProps(before.body) !== bodyProps(after.body))
		push('regression', `body: ${detail([before.body], [after.body])}`);
	if (before.profile.join('\n') !== after.profile.join('\n')) {
		const changed = before.profile.filter((line, index) => line !== after.profile[index]).length;
		push(
			'regression',
			`profile: ${before.profile.length} → ${after.profile.length} elements, ${changed} differ: ${detail(before.profile, after.profile)}`
		);
	}
	if (Math.abs(before.height - after.height) > 1) {
		push(shiftKind ?? 'regression', `page height ${before.height} → ${after.height}`, {
			reason: shiftKind ? SHIFTED : undefined
		});
	}
	for (const error of after.errors) {
		if (!before.errors.includes(error)) push('regression', `page error only in new: ${error}`);
	}
	return findings;
}

/** Pixel diff of two screenshots, attributed to cards; classified like the DOM differences. */
function pixels(
	view: string,
	oldShot: Buffer,
	newShot: Buffer,
	before: Snapshot,
	after: Snapshot,
	records: Records,
	domFindings: Finding[]
): { findings: Finding[]; diff: Buffer; ratio: number } {
	const a = PNG.sync.read(oldShot);
	const b = PNG.sync.read(newShot);
	const width = Math.min(a.width, b.width);
	const height = Math.min(a.height, b.height);
	const crop = (png: PNG) => {
		if (png.width === width && png.height === height) return png.data;
		const out = Buffer.alloc(width * height * 4);
		for (let y = 0; y < height; y++)
			png.data.copy(out, y * width * 4, y * png.width * 4, y * png.width * 4 + width * 4);
		return out;
	};
	const diff = new PNG({ width, height });
	const total = pixelmatch(crop(a), crop(b), diff.data, width, height, {
		threshold: 0.15,
		alpha: 0.2
	});
	// Count differing pixels (pure red in pixelmatch's output) per card, by the old position.
	const rects = Object.entries(before.cards).map(([id, card]) => ({
		id,
		rect: card.rect,
		count: 0
	}));
	const inside = new Uint8Array(width * height);
	for (const entry of rects) {
		const [x, y, w, h] = entry.rect;
		for (let row = Math.max(0, y); row < Math.min(height, y + h); row++)
			for (let col = Math.max(0, x); col < Math.min(width, x + w); col++)
				inside[row * width + col] = 1;
	}
	let outside = 0;
	let outsideArea = 0;
	const data = diff.data;
	for (let index = 0; index < width * height; index++) {
		const red = data[index * 4] === 255 && data[index * 4 + 1] === 0 && data[index * 4 + 2] === 0;
		if (!inside[index]) {
			outsideArea++;
			if (red) outside++;
		}
	}
	for (const entry of rects) {
		const [x, y, w, h] = entry.rect;
		for (let row = Math.max(0, y); row < Math.min(height, y + h); row++)
			for (let col = Math.max(0, x); col < Math.min(width, x + w); col++) {
				const at = (row * width + col) * 4;
				if (data[at] === 255 && data[at + 1] === 0 && data[at + 2] === 0) entry.count++;
			}
	}
	const findings: Finding[] = [];
	const explained = (card?: string) =>
		domFindings.find((finding) => finding.card === card && finding.kind !== 'regression');
	const shift = domFindings.find(
		(finding) => finding.reason === SHIFTED || finding.reason === TIED
	);
	const layoutMoved = !!shift;
	if (domFindings.some((finding) => finding.what.startsWith('empty state')))
		return { findings: [], diff: PNG.sync.write(diff), ratio: total / (width * height) };
	const pageExplained = domFindings.find((finding) => finding.what.startsWith('page height'));
	for (const entry of rects) {
		const area = Math.max(1, entry.rect[2] * entry.rect[3]);
		if (entry.count / area <= CARD_TOLERANCE) continue;
		const record = records.cards.get(entry.id);
		const type = record?.type;
		const known = explained(entry.id);
		const text = before.cards[entry.id]?.text === after.cards[entry.id]?.text;
		let kind: Kind = 'regression';
		let reason: string | undefined;
		if (known) [kind, reason] = [known.kind, known.reason];
		else if (expectedFor(record)) [kind, reason] = ['expected', expectedFor(record)];
		else if (type && LIVE.has(type)) [kind, reason] = ['live', text ? 'live media' : undefined];
		else if (shift) [kind, reason] = [shift.kind, SHIFTED];
		findings.push({
			kind,
			view,
			what: `pixels: ${((entry.count / area) * 100).toFixed(1)}% of the card differ`,
			card: entry.id,
			type,
			reason
		});
	}
	if (outside / Math.max(1, outsideArea) > PAGE_TOLERANCE) {
		findings.push({
			kind: shift?.kind ?? (pageExplained ? 'expected' : 'regression'),
			view,
			what: `pixels: ${((outside / outsideArea) * 100).toFixed(2)}% outside the cards differ`,
			reason: layoutMoved || pageExplained ? SHIFTED : undefined
		});
	}
	return { findings, diff: PNG.sync.write(diff), ratio: total / (width * height) };
}

// --- Run ---------------------------------------------------------------------------------------

interface SiteResult {
	site: string;
	did: string;
	reasons: string[];
	verdict: 'same' | 'expected' | 'live' | 'index' | 'regression' | 'failed';
	findings: Finding[];
	pixelRatio: Record<string, number>;
	error?: string;
	seconds: number;
}

async function runSite(browser: Browser, site: Site): Promise<SiteResult> {
	const started = Date.now();
	const key = site.handle ?? site.did;
	const result: SiteResult = {
		site: key,
		did: site.did,
		reasons: site.reasons,
		verdict: 'same',
		findings: [],
		pixelRatio: {},
		seconds: 0
	};
	const shots: Record<string, Buffer> = {};
	try {
		const records = await siteRecords(site.did);
		for (const view of VIEWS) {
			const contexts = await Promise.all(
				[0, 1].map(() =>
					browser.newContext({
						viewport: { width: view.width, height: view.height },
						colorScheme: view.schemes[0],
						reducedMotion: 'reduce',
						userAgent: undefined
					})
				)
			);
			try {
				const pages = await Promise.all(
					contexts.map(async (context) => {
						await context.addInitScript('globalThis.__name = (fn) => fn');
						return context.newPage();
					})
				);
				const errors: string[][] = [[], []];
				pages.forEach((page, index) =>
					page.on('pageerror', (error) => errors[index].push(error.message))
				);
				const urls = [`${OLD}/${key}`, `${NEW}/p/${key}`];
				const statuses = await Promise.all(
					pages.map((page, index) =>
						load(page, urls[index]).catch(async () => load(page, urls[index]))
					)
				);
				for (const scheme of view.schemes) {
					const name = `${view.name}-${scheme}`;
					if (scheme !== view.schemes[0]) {
						await Promise.all(pages.map((page) => page.emulateMedia({ colorScheme: scheme })));
						// Both apps follow the system setting through a media query listener; wait for it.
						await Promise.all(
							pages.map((page) =>
								page
									.waitForFunction(
										(dark) => document.documentElement.classList.contains('dark') === dark,
										scheme === 'dark',
										{ timeout: 3000 }
									)
									.catch(() => {})
							)
						);
						await pages[0].waitForTimeout(400);
					}
					const [before, after] = (await Promise.all(
						pages.map(async (page, index) => ({
							...(await snapshot(page)),
							status: statuses[index],
							errors: [...errors[index]]
						}))
					)) as [Snapshot, Snapshot];
					const dom = compare(name, before, after, records);
					blameIndex(dom, records);
					result.findings.push(...dom);
					if (statuses[0] === 200 && statuses[1] === 200) {
						// One at a time: two parallel full-page captures sometimes fail in headless Chromium.
						const oldShot = await shoot(pages[0]);
						const newShot = await shoot(pages[1]);
						const pixel = pixels(name, oldShot, newShot, before, after, records, dom);
						blameIndex(pixel.findings, records);
						result.findings.push(...pixel.findings);
						result.pixelRatio[name] = Number(pixel.ratio.toFixed(5));
						if (pixel.findings.length || dom.some((finding) => finding.kind === 'regression')) {
							shots[`${name}.old`] = oldShot;
							shots[`${name}.new`] = newShot;
							shots[`${name}.diff`] = pixel.diff;
						}
					}
				}
			} finally {
				await Promise.all(contexts.map((context) => context.close()));
			}
		}
	} catch (error) {
		result.verdict = 'failed';
		result.error = (error as Error).message.split('\n')[0];
	}
	const kinds = new Set(result.findings.map((finding) => finding.kind));
	if (result.verdict !== 'failed')
		result.verdict = kinds.has('regression')
			? 'regression'
			: kinds.has('index')
				? 'index'
				: kinds.has('expected')
					? 'expected'
					: kinds.has('live')
						? 'live'
						: 'same';
	if (Object.keys(shots).length && result.verdict !== 'live') {
		mkdirSync(`${OUT}/shots`, { recursive: true });
		const safe = key.replace(/[^a-z0-9.-]/gi, '_');
		for (const [name, buffer] of Object.entries(shots))
			writeFileSync(`${OUT}/shots/${safe}.${name}.png`, buffer);
	}
	result.seconds = Math.round((Date.now() - started) / 1000);
	return result;
}

function report(results: SiteResult[], seconds: number): string {
	const count = (verdict: SiteResult['verdict']) =>
		results.filter((result) => result.verdict === verdict).length;
	const regressions = results.filter((result) => result.verdict === 'regression');
	const failed = results.filter((result) => result.verdict === 'failed');
	const verdict = regressions.length
		? `FAIL: ${regressions.length} of ${results.length} sites with regressions`
		: failed.length
			? `INCOMPLETE: no regressions, ${failed.length} sites failed to load`
			: `PASS: ${results.length} sites, no regressions`;
	const lines = [
		`# Live parity: ${OLD} → ${NEW}/p`,
		'',
		`**${verdict}**`,
		'',
		`${new Date().toISOString().slice(0, 16)} UTC, ${FAST ? 'fast (1440 light)' : '1440 and 390, light and dark'}, ${Math.round(seconds / 60)} min. ` +
			`Same: ${count('same')}, expected only: ${count('expected')}, live data only: ${count('live')}, index lag: ${count('index')}, regression: ${count('regression')}, failed: ${count('failed')}.`,
		'',
		"Kinds: **regression** (not explained), **index** (atmo.page's index holds other versions of the cards than blento.app's; rerun later), **expected** (a decided difference), **live** (data that changes between loads).",
		''
	];
	const safe = (key: string) => key.replace(/[^a-z0-9.-]/gi, '_');
	const section = (title: string, list: SiteResult[], kinds: Kind[]) => {
		if (!list.length) return;
		lines.push(`## ${title}`, '');
		for (const result of list) {
			lines.push(`### ${result.site}`, '', `In the sample for: ${result.reasons.join('; ')}.`, '');
			if (result.error) lines.push(`Error: ${result.error}`, '');
			// The same finding in several views is listed once, with its views.
			const grouped = new Map<string, Finding & { views: string[] }>();
			const shifted = new Map<string, { kind: Kind; views: Set<string>; cards: Set<string> }>();
			for (const finding of result.findings.filter((finding) => kinds.includes(finding.kind))) {
				if (finding.reason === SHIFTED) {
					const entry = shifted.get(finding.kind) ?? {
						kind: finding.kind,
						views: new Set(),
						cards: new Set()
					};
					entry.views.add(finding.view);
					entry.cards.add(finding.card ?? 'page');
					shifted.set(finding.kind, entry);
					continue;
				}
				const id = `${finding.kind}|${finding.card ?? ''}|${finding.what.replace(/\d+(\.\d+)?%/, '%')}`;
				const entry = grouped.get(id);
				if (entry) {
					if (!entry.views.includes(finding.view)) entry.views.push(finding.view);
				} else grouped.set(id, { ...finding, views: [finding.view] });
			}
			// Cards of one type with the same difference are listed once.
			const byType = new Map<string, Finding & { views: string[]; cards: string[] }>();
			for (const finding of grouped.values()) {
				const what = finding.what.replace(/"[^"]*"/g, '"…"').replace(/\d+(\.\d+)?%/g, '…%');
				const id = `${finding.kind}|${finding.type ?? finding.card ?? ''}|${what}|${finding.reason ?? ''}`;
				const entry = byType.get(id);
				if (entry) {
					if (finding.card && !entry.cards.includes(finding.card)) entry.cards.push(finding.card);
					for (const view of finding.views) if (!entry.views.includes(view)) entry.views.push(view);
				} else byType.set(id, { ...finding, cards: finding.card ? [finding.card] : [] });
			}
			for (const finding of byType.values()) {
				const cards =
					finding.cards.length > 1
						? `${finding.cards.length} cards (${finding.type ?? '?'}), e.g. ${finding.cards[0]}: `
						: finding.card
							? `card ${finding.card}${finding.type ? ` (${finding.type})` : ''}: `
							: '';
				const reason = finding.reason ? ` — ${finding.reason}` : '';
				lines.push(
					`- **${finding.kind}** [${finding.views.join(', ')}] ${cards}${finding.what}${reason}`
				);
			}
			for (const entry of shifted.values()) {
				const count = entry.cards.size - (entry.cards.has('page') ? 1 : 0);
				lines.push(
					`- **${entry.kind}** [${[...entry.views].join(', ')}] ${count} cards and the page moved as a consequence (${SHIFTED})`
				);
			}
			const views = [
				...new Set(result.findings.filter((f) => f.kind === 'regression').map((f) => f.view))
			];
			for (const view of views.slice(0, 2))
				lines.push(
					`- ${view}: [old](shots/${safe(result.site)}.${view}.old.png) · [new](shots/${safe(result.site)}.${view}.new.png) · [diff](shots/${safe(result.site)}.${view}.diff.png)`
				);
			lines.push('');
		}
	};
	section('Regressions', regressions, ['regression']);
	section('Failed to load', failed, []);
	section(
		'Index lag (the two indexes hold different versions of the site)',
		results.filter((result) => result.verdict === 'index'),
		['index']
	);
	section(
		'Expected differences only',
		results.filter((result) => result.verdict === 'expected'),
		['expected']
	);
	lines.push(
		'## Every site',
		'',
		'| Site | Verdict | Regression / index / expected / live | Seconds |',
		'| --- | --- | --- | --- |'
	);
	for (const result of results) {
		const n = (kind: Kind) => result.findings.filter((finding) => finding.kind === kind).length;
		lines.push(
			`| ${result.site} | ${result.verdict} | ${n('regression')} / ${n('index')} / ${n('expected')} / ${n('live')} | ${result.seconds} |`
		);
	}
	return lines.join('\n') + '\n';
}

mkdirSync(OUT, { recursive: true });
console.log(`${sites.length} sites, ${FAST ? 'fast' : 'full'}, → ${OUT}`);
const browser = await chromium.launch();
const results: SiteResult[] = [];
const started = Date.now();
for (const [index, site] of sites.entries()) {
	let result = await runSite(browser, site);
	// One retry: headless Chromium sometimes fails a full-page capture.
	if (result.verdict === 'failed') result = await runSite(browser, site);
	results.push(result);
	const n = (kind: Kind) => result.findings.filter((finding) => finding.kind === kind).length;
	console.log(
		`[${index + 1}/${sites.length}] ${result.site}: ${result.verdict} (${n('regression')} regression, ${n('index')} index, ${n('expected')} expected, ${n('live')} live) ${result.seconds}s${result.error ? ` ${result.error}` : ''}`
	);
	writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, '\t'));
	await new Promise((done) => setTimeout(done, PAUSE_MS));
}
await browser.close();
const seconds = (Date.now() - started) / 1000;
const markdown = report(results, seconds);
writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, '\t'));
writeFileSync(`${OUT}/report.md`, markdown);
console.log(markdown.split('\n')[2]);
console.log(`${OUT}/report.md`);
process.exit(results.some((result) => result.verdict === 'regression') ? 1 : 0);
