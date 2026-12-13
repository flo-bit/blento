/**
 * The content verdict: is everything still there, in the same order and grouping, whatever the
 * look? Compares two content snapshots (`capture.ts`) of one site and view: every card, its text,
 * link targets, image sources (by blob CID or normalised URL), embeds and list items; the order
 * of the cards and which section each is in; the profile, navigation and footer links; title and
 * status. Strict: any loss or change is a regression unless the card's data is live, the two
 * indexes hold different records, or (against blento.app) it is a decided difference.
 */
import type { ContentItem, ContentSnapshot } from './capture.ts';
import {
	LIVE,
	TIED,
	contentChangeFor,
	droppedFor,
	newError,
	type Finding,
	type Kind,
	type Records
} from './rules.ts';

export interface ContentOptions {
	view: string;
	/** The two sides' origins, so links to the site itself compare equal. */
	oldOrigin: string;
	newOrigin: string;
	records?: Records;
	/** The old side is blento.app (live or archived): the decided differences apply. */
	legacy: boolean;
	/** The site's DID and handles (the sample's and the current one): links by any are the same. */
	identity?: { did: string; handle?: string; aliases?: string[] };
}

/**
 * A URL in a form that two renders of the same content share: links to the site itself lose the
 * origin and the `/p/` prefix, Bluesky CDN and `getBlob` images become `blob:<cid>`, hosts are
 * lower case and a trailing slash is dropped.
 */
export function normalizeUrl(
	raw: string,
	origin: string,
	identity?: { did: string; handle?: string; aliases?: string[] }
): string {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return raw.trim();
	}
	const cdn = /^\/img\/[^/]+\/plain\/[^/]+\/([a-z0-9]+)(@\w+)?$/i.exec(url.pathname);
	if (cdn) return `blob:${cdn[1]}`;
	if (url.pathname.endsWith('/com.atproto.sync.getBlob') && url.searchParams.get('cid'))
		return `blob:${url.searchParams.get('cid')}`;
	let out: string;
	let path = url.pathname.replace(/\/$/, '') || '/';
	// The site's own origin, and blento.app (links written while the site lived there), are "self".
	if (url.host === new URL(origin).host || url.host === 'blento.app') {
		path = path.replace(/^\/p\//, '/');
		out = `site:${path}${url.search}${url.hash}`;
	} else if (url.protocol === 'http:' || url.protocol === 'https:') {
		// http and https name the same thing here (browsers upgrade images on an https page).
		out = `https://${url.host.toLowerCase()}${path}${url.search}${url.hash}`;
	} else out = raw.trim();
	// A link by DID, by the sample's handle or by the current handle is the same link.
	if (identity) {
		const names = [identity.did, identity.handle, ...(identity.aliases ?? [])].filter(
			(name): name is string => !!name
		);
		for (const name of names) {
			out = out.replace(
				new RegExp(`(^site:/|/profile/|/)${escape(name)}(?=$|[/?#])`, 'i'),
				'$1@self'
			);
		}
	}
	return out;
}

/** Against blento.app, content only the new render has is not a loss (listed, not failed). */
const ADDED = 'added since blento.app; nothing lost';

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

// Only the digits tick. The old NumberFlow clock exposed separators and a zone
// abbreviation; a List clock now exposes its city and the actual time.
function clockTick(before: string, after: string, data: Record<string, unknown>) {
	const time = /\b\d{1,2}:\d{2}(?::\d{2})?\b/;
	if (time.test(before) && time.test(after))
		return before.replace(time, '#') === after.replace(time, '#');
	if (data.label || typeof data.timezone !== 'string' || !/^: : GMT[+-]\d{1,2}$/.test(before))
		return false;
	const city = data.timezone.split('/').at(-1)?.replaceAll('_', ' ');
	return after.replace(time, '#') === `${city} #`;
}

/** Live cards that show a single latest item. */
const SINGLE_ITEM = new Set(
	'latestPost latestLivestream livestreamEmbed listenbrainzNowPlaying statusphere bufoStatus blueskyPost'.split(
		' '
	)
);

/** A live card's category lost all of its entries, or more than half and at least 3. */
export const shrunk = (before: number, after: number) =>
	before > 0 && (after === 0 || (after < before / 2 && before - after >= 3));

/** Items of `a` missing from `b`, counting duplicates. */
function missingFrom(a: readonly string[], b: readonly string[]): string[] {
	const left = new Map<string, number>();
	for (const value of b) left.set(value, (left.get(value) ?? 0) + 1);
	const out: string[] = [];
	for (const value of a) {
		const count = left.get(value) ?? 0;
		if (count) left.set(value, count - 1);
		else out.push(value);
	}
	return out;
}

/** Longest common subsequence of two id lists: the ids outside it changed place. */
function moved(a: string[], b: string[]): string[] {
	const n = a.length;
	const m = b.length;
	if (n * m > 4_000_000) return [];
	const table = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
	for (let i = n - 1; i >= 0; i--)
		for (let j = m - 1; j >= 0; j--)
			table[i][j] =
				a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
	const keep = new Set<string>();
	for (let i = 0, j = 0; i < n && j < m;) {
		if (a[i] === b[j]) {
			keep.add(a[i]);
			i++;
			j++;
		} else if (table[i + 1][j] >= table[i][j + 1]) i++;
		else j++;
	}
	return a.filter((id) => !keep.has(id));
}

const list = (values: string[], limit = 3) =>
	values
		.slice(0, limit)
		.map((value) => value.slice(0, 120))
		.join(', ') + (values.length > limit ? ` (+${values.length - limit})` : '');

export function compareContent(
	before: ContentSnapshot,
	after: ContentSnapshot,
	options: ContentOptions
): Finding[] {
	const { view, records, legacy } = options;
	const findings: Finding[] = [];
	const push = (kind: Kind, what: string, extra: Partial<Finding> = {}) =>
		findings.push({ layer: 'content', kind, view, what, ...extra });
	const urls = (values: string[], origin: string) =>
		values.map((url) => normalizeUrl(url, origin, options.identity));
	const oldUrls = (values: string[]) => urls(values, options.oldOrigin);
	const newUrls = (values: string[]) => urls(values, options.newOrigin);

	if (before.status !== 200 || after.status !== 200) {
		if (before.status !== after.status) {
			// The old render failed: there was nothing to lose.
			const fixed = before.status >= 500 && after.status === 200;
			push(fixed ? 'expected' : 'regression', `HTTP ${before.status} → ${after.status}`, {
				reason: fixed ? 'the old side failed to render the page' : undefined
			});
		}
		return findings;
	}
	if (legacy && before.empty && !after.empty && after.items.length) {
		push('expected', `empty state → ${after.items.length} cards`, {
			reason: 'pre-page cards now shown'
		});
		return findings;
	}
	if (clean(before.title) !== clean(after.title))
		push('regression', `title "${before.title}" → "${after.title}"`);

	const a = new Map(before.items.map((item) => [item.id, item]));
	const b = new Map(after.items.map((item) => [item.id, item]));
	for (const item of before.items) {
		const next = b.get(item.id);
		const record = records?.cards.get(item.id);
		const type = record?.type;
		const decided = legacy ? contentChangeFor(record) : undefined;
		const live = !!type && LIVE.has(type);
		if (!next) {
			const reason = legacy && records ? droppedFor(record, records) : undefined;
			push(reason ? 'expected' : 'regression', `missing in new ("${item.text.slice(0, 60)}")`, {
				card: item.id,
				type,
				reason:
					reason ??
					(/^Unsupported card type/.test(item.text)
						? 'unknown card type: placeholder before, nothing now'
						: undefined)
			});
			continue;
		}
		compareItem(item, next);
		function compareItem(old: ContentItem, now: ContentItem) {
			/**
			 * A live card may change its values (other posts, other plays), not lose its content: a
			 * category that ends up empty, or loses more than half (at least 3), is a regression.
			 */
			const kindFor = (lost: boolean, before = 0, after = 0): Kind => {
				if (decided) return 'expected';
				if (!live) return 'regression';
				if (lost && newError(old.text, now.text)) return 'regression';
				if (lost && shrunk(before, after)) return 'regression';
				return 'live';
			};
			const extra = { card: old.id, type, reason: decided };
			// Past 4,000 characters only the hash of the whole text tells (archives before it have none).
			const longChanged = !!old.textHash && !!now.textHash && old.textHash !== now.textHash;
			if (clean(old.text) !== clean(now.text) || longChanged) {
				// An image link's screen-reader fallback now uses the author's alt text.
				// Require the original visible caption and every other word to be unchanged.
				const alt = record?.data.alt;
				const altFallback =
					type === 'image' &&
					typeof alt === 'string' &&
					!!alt.trim() &&
					!record?.data.hrefText &&
					!!record?.data.href &&
					/^Learn more( |$)/.test(old.text) &&
					(old.textLength ?? 0) <= 4000 &&
					(now.textLength ?? 0) <= 4000 &&
					clean(now.text) === clean(alt + old.text.slice('Learn more'.length));
				const liveText =
					live &&
					!newError(old.text, now.text) &&
					(type !== 'clock' || clockTick(clean(old.text), clean(now.text), record!.data));
				push(
					decided || altFallback ? 'expected' : liveText ? 'live' : 'regression',
					`text "${old.text.slice(0, 70)}" → "${now.text.slice(0, 70)}"`,
					altFallback
						? { ...extra, reason: 'image link uses its stored alt text instead of Learn more' }
						: extra
				);
			}
			// Images the new render asked for but the network did not deliver (third-party hosts):
			// not lost by the renderer.
			const failed = new Set(newUrls(after.failedImages ?? []));
			// A card that shows one latest item (a post, a status) showing another one: a category may
			// empty with the new value.
			const newValue = SINGLE_ITEM.has(type ?? '') && clean(old.text) !== clean(now.text);
			for (const [name, left, right] of [
				['links', oldUrls(old.links), newUrls(now.links)],
				['images', oldUrls(old.images), newUrls(now.images)],
				['embeds', oldUrls(old.embeds), newUrls(now.embeds)]
			] as const) {
				const missing = missingFrom(left, right);
				const unloaded = name === 'images' ? missing.filter((url) => failed.has(url)) : [];
				const lost = missing.filter((url) => !unloaded.includes(url));
				const added = missingFrom(right, left);
				if (unloaded.length)
					push('live', `images did not load in new: ${list(unloaded)}`, {
						...extra,
						reason: 'image failed to load (network, not the renderer)'
					});
				if (lost.length)
					push(
						newValue && live ? 'live' : kindFor(true, left.length - unloaded.length, right.length),
						`${name} missing in new: ${list(lost)}${live ? ` (${left.length} → ${right.length})` : ''}`,
						extra
					);
				if (added.length)
					push(
						legacy && !decided ? 'expected' : kindFor(false),
						`${name} only in new: ${list(added)}`,
						legacy && !decided ? { ...extra, reason: ADDED } : extra
					);
			}
			if (old.items !== now.items)
				push(
					kindFor(now.items < old.items, old.items, now.items),
					`list items ${old.items} → ${now.items}`,
					extra
				);
		}
	}
	for (const item of after.items) {
		if (a.has(item.id)) continue;
		push('regression', `only in new ("${item.text.slice(0, 60)}")`, {
			card: item.id,
			type: records?.cards.get(item.id)?.type
		});
	}

	// Order: the cards both renders have, in document order.
	// Cards the two indexes hold in other versions are left out: their place is index lag.
	const fresh = (id: string) => !records?.stale.has(id);
	const common = before.items
		.filter((item) => b.has(item.id) && fresh(item.id))
		.map((item) => item.id);
	const commonAfter = after.items
		.filter((item) => a.has(item.id) && fresh(item.id))
		.map((item) => item.id);
	// Cards dropped by decision leave a gap the grid closes; the cards after them may change place.
	const droppedGroups = new Set(
		findings
			.filter((finding) => finding.kind === 'expected' && finding.what.startsWith('missing in new'))
			.map((finding) => a.get(finding.card!)!.group)
	);
	for (const id of moved(common, commonAfter)) {
		const record = records?.cards.get(id);
		const tied = legacy && !!records?.tied.has(id);
		const hero = legacy && !!record?.section && !!records?.heroSections.has(record.section);
		const gap = legacy && droppedGroups.has(a.get(id)!.group);
		push(
			tied || hero || gap ? 'expected' : 'regression',
			'order: the card changed place among the cards',
			{
				card: id,
				type: record?.type,
				reason: tied
					? TIED
					: hero
						? 'hero section gone; card in a grid'
						: gap
							? 'moved up into the place of a card that is gone (decided)'
							: undefined
			}
		);
	}
	// Grouping: two cards share a section before exactly when they share one after.
	const groupAfter = new Map<number, Set<number>>();
	const groupBefore = new Map<number, Set<number>>();
	for (const id of common) {
		const [g, h] = [a.get(id)!.group, b.get(id)!.group];
		groupAfter.set(g, (groupAfter.get(g) ?? new Set()).add(h));
		groupBefore.set(h, (groupBefore.get(h) ?? new Set()).add(g));
	}
	for (const id of common) {
		const [g, h] = [a.get(id)!.group, b.get(id)!.group];
		if (groupAfter.get(g)!.size === 1 && groupBefore.get(h)!.size === 1) continue;
		const record = records?.cards.get(id);
		const hero =
			legacy &&
			[...groupBefore.get(h)!].some((group) =>
				before.items.some(
					(item) =>
						item.group === group &&
						!!records?.heroSections.has(records.cards.get(item.id)?.section ?? '')
				)
			);
		push(hero ? 'expected' : 'regression', `grouping: section ${g} → ${h}`, {
			card: id,
			type: record?.type,
			reason: hero ? 'hero section gone; card in a grid' : undefined
		});
	}

	// The product credit is absolute even on a local candidate. Only the exact footer
	// homepage is equivalent to the former blento.app credit, never an authored link.
	const footerUrls = (snapshot: ContentSnapshot, origin: string) => [
		...new Set(
			(snapshot.footer ?? [])
				.flatMap((footer) => footer.links)
				.map((href) =>
					href === 'https://atmo.page/' ? 'site:/' : normalizeUrl(href, origin, options.identity)
				)
		)
	];
	// Profile, navigation, footer.
	if (clean(before.profile.text) !== clean(after.profile.text))
		push(
			'regression',
			`profile text "${before.profile.text.slice(0, 80)}" → "${after.profile.text.slice(0, 80)}"`
		);
	for (const [name, left, right] of [
		['profile links', oldUrls(before.profile.links), newUrls(after.profile.links)],
		['profile images', oldUrls(before.profile.images), newUrls(after.profile.images)],
		// Each page once: the menu's Home item and a header link to the same page are one way there
		// (atmo.page dropped the header's avatar and name, which linked home, in #433).
		['navigation links', [...new Set(oldUrls(before.chrome))], [...new Set(newUrls(after.chrome))]],
		['footer links', footerUrls(before, options.oldOrigin), footerUrls(after, options.newOrigin)]
	] as const) {
		const lost = missingFrom(left, right);
		const added = missingFrom(right, left);
		// Not decided: the avatar linking to the site's home instead of the custom domain is a
		// product regression (being fixed), so it fails.
		const kind: Kind = 'regression';
		const reason = undefined;
		if (lost.length) push(kind, `${name} missing in new: ${list(lost)}`, { reason });
		if (added.length) push(kind, `${name} only in new: ${list(added)}`, { reason });
	}
	return findings;
}
