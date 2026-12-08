/**
 * Picks the site sample for `live-parity.ts` from a local index D1 (a fresh one from Alluvium:
 * `pnpm --filter @blento/web exec contrail backfill --alluvium`) and writes
 * `live-parity-sites.json`, one entry per site with the reasons it is in the sample.
 *
 *   pnpm exec tsx live-parity-select.ts --db <path to the D1 .sqlite> [--random 40]
 *
 * Handles come from the public Bluesky AppView; accounts without a profile are left out.
 */
import { writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const args = process.argv.slice(2);
const flag = (name: string, fallback?: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args[index + 1] : fallback;
};
const dbPath = flag('db');
if (!dbPath) throw new Error('--db <path to the index .sqlite> is required');
const randomCount = Number(flag('random', '40'));
const out = flag('out', new URL('./live-parity-sites.json', import.meta.url).pathname)!;

const db = new DatabaseSync(dbPath, { readOnly: true });
const rows = <T>(sql: string) => db.prepare(sql).all() as T[];

const picked = new Map<string, Set<string>>();
const add = (did: string, reason: string) => {
	if (!picked.has(did)) picked.set(did, new Set());
	picked.get(did)!.add(reason);
};

// Card types: per type, two sites (one for rare types). Prefer sites already in the sample, then
// sites with few cards, so each page stays readable.
const typeRows = rows<{ did: string; type: string; n: number }>(`
	select did, json_extract(record, '$.cardType') as type,
		(select count(*) from records_card c2 where c2.did = c.did) as n
	from records_card c group by did, type order by type, n`);
const byType = new Map<string, { did: string; n: number }[]>();
for (const row of typeRows) {
	if (!row.type) continue;
	if (!byType.has(row.type)) byType.set(row.type, []);
	byType.get(row.type)!.push(row);
}
// Large pages first, so their types are covered by them.
for (const row of rows<{ did: string; n: number }>(
	`select did, count(*) as n from records_card group by did order by n desc limit 4`
)) {
	add(row.did, `very large page (${row.n} cards)`);
}
for (const [type, sites] of [...byType].sort((a, b) => a[1].length - b[1].length)) {
	const want = sites.length >= 20 ? 2 : 1;
	const ordered = [
		...sites.filter((site) => picked.has(site.did)),
		...sites.filter((site) => !picked.has(site.did) && site.n >= 3)
	];
	for (const site of (ordered.length ? ordered : sites).slice(0, want)) {
		add(site.did, `card type ${type}`);
	}
}

// Multi-section pages and section heading cards.
for (const row of rows<{ did: string; n: number }>(`
	select did, count(*) as n from records_section where json_extract(record, '$.page') = 'blento.self'
	group by did having n > 1 order by n desc`)) {
	add(row.did, `${row.n} sections on the main page`);
}
for (const row of rows<{ did: string }>(`
	select did from records_section where json_extract(record, '$.sectionType') = 'hero'`)) {
	add(row.did, 'hero section');
}
// Subpage owners (subpages are gone on blento.app; only the main page is compared).
for (const row of rows<{ did: string; pages: string }>(`
	select did, group_concat(rkey) as pages from records_page where rkey != 'blento.self'
	group by did`)) {
	add(row.did, `subpage owner (${row.pages})`);
}
// Custom domains.
for (const row of rows<{ did: string; url: string }>(`
	select did, json_extract(record, '$.url') as url from records_page
	where rkey = 'blento.self' and json_extract(record, '$.url') not like 'https://blento.app/%'
	order by did limit 10`)) {
	add(row.did, `custom domain ${row.url}`);
}
// Every accent and base colour in use, plus profile position and hidden profile.
const prefs = rows<{ did: string; key: string; value: string }>(`
	select did, 'accent' as key, json_extract(record, '$.preferences.accentColor') as value from records_page where rkey = 'blento.self'
	union all select did, 'base', json_extract(record, '$.preferences.baseColor') from records_page where rkey = 'blento.self'
	union all select did, 'profilePosition', json_extract(record, '$.preferences.profilePosition') from records_page where rkey = 'blento.self'
	union all select did, 'hideProfileSection', json_extract(record, '$.preferences.hideProfileSection') from records_page where rkey = 'blento.self'
	union all select did, 'layoutMode', json_extract(record, '$.preferences.layoutMode') from records_page where rkey = 'blento.self'`);
const seenPref = new Set<string>();
for (const row of [...prefs].sort(
	(a, b) => Number(picked.has(b.did)) - Number(picked.has(a.did))
)) {
	if (row.value == null) continue;
	const key = `${row.key}=${row.value}`;
	if (seenPref.has(key)) continue;
	seenPref.add(key);
	add(row.did, `theme ${key}`);
}
// Coloured cards in dark mode: the sites with the most cards of their own colour.
for (const row of rows<{ did: string; n: number }>(`
	select did, count(*) as n from records_card
	where json_extract(record, '$.color') not in ('base', 'transparent')
	group by did order by n desc limit 4`)) {
	add(row.did, `dark mode: ${row.n} coloured cards`);
}
// Known decided differences, so the classifier is exercised on each.
const known: [string, string][] = [
	[
		`select did from records_card where json_extract(record, '$.cardType') = 'statusphere'
		and coalesce(json_extract(record, '$.cardData.mode'), '') != 'statusphere'
		and json_extract(record, '$.cardData.emoji') is null limit 2`,
		'known: status card without an emoji'
	],
	[
		`select did from records_card where json_extract(record, '$.cardType') = 'friends'
		and coalesce(json_array_length(json_extract(record, '$.cardData.friends')), 0) = 0 limit 2`,
		'known: empty friends card'
	],
	[
		`select did from records_card where json_extract(record, '$.cardType') = 'button'
		and json_extract(record, '$.cardData.href') like '#%' limit 2`,
		'known: button with a #fragment href'
	],
	[
		`select did from records_card where json_extract(record, '$.cardType') = 'rssFeed'
		and json_extract(record, '$.cardData.href') is null limit 2`,
		'known: RSS card without a feed'
	]
];
for (const [sql, reason] of known)
	for (const row of rows<{ did: string }>(sql)) add(row.did, reason);

// The sites whose cards have no `page` (today: "No blento yet").
const prePage = rows<{ did: string }>(`
	select distinct did from records_card where json_extract(record, '$.page') is null
	and did not in (select did from records_card where json_extract(record, '$.page') is not null)`);
for (const row of prePage) add(row.did, 'pre-page cards (no `page` field)');

// Random ordinary sites: 3 to 40 cards on the main page, a fixed seed.
let seed = 20261207;
const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const ordinary = rows<{ did: string }>(`
	select did from records_card where json_extract(record, '$.page') = 'blento.self'
	group by did having count(*) between 3 and 40 order by did`)
	.map((row) => ({ did: row.did, key: random() }))
	.sort((a, b) => a.key - b.key)
	.filter((row) => !picked.has(row.did));

// Handles from the public AppView, 25 at a time.
async function profiles(dids: string[]) {
	const handles = new Map<string, string>();
	for (let index = 0; index < dids.length; index += 25) {
		const url = new URL('https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles');
		for (const did of dids.slice(index, index + 25)) url.searchParams.append('actors', did);
		const response = await fetch(url);
		if (!response.ok) throw new Error(`getProfiles ${response.status}`);
		const data = (await response.json()) as { profiles: { did: string; handle: string }[] };
		for (const profile of data.profiles) handles.set(profile.did, profile.handle);
	}
	return handles;
}

const handles = await profiles([...picked.keys()]);
for (const did of [...picked.keys()]) if (!handles.has(did)) picked.delete(did);
let randomAdded = 0;
for (let index = 0; randomAdded < randomCount && index < ordinary.length; index += 25) {
	const batch = ordinary.slice(index, index + 25).map((row) => row.did);
	const found = await profiles(batch);
	for (const did of batch) {
		if (randomAdded >= randomCount || !found.has(did)) continue;
		handles.set(did, found.get(did)!);
		add(did, 'random ordinary site');
		randomAdded++;
	}
}

const sites = [...picked].map(([did, reasons]) => {
	const handle = handles.get(did);
	return {
		did,
		handle: handle && handle !== 'handle.invalid' ? handle : undefined,
		reasons: [...reasons]
	};
});
writeFileSync(
	out,
	JSON.stringify(
		{ generated: new Date().toISOString().slice(0, 10), source: 'Alluvium D1', sites },
		null,
		'\t'
	) + '\n'
);
console.log(`${sites.length} sites → ${out}`);
const count = (prefix: string) =>
	sites.filter((site) => site.reasons.some((reason) => reason.startsWith(prefix))).length;
for (const prefix of [
	'card type',
	'very large',
	'sections',
	'hero',
	'subpage',
	'custom domain',
	'theme',
	'dark mode',
	'known',
	'pre-page',
	'random'
]) {
	console.log(`  ${prefix}: ${count(prefix)}`);
}
