/**
 * Dry run of the migration mapping over the whole local snapshot (read-only). Validates every
 * output record against the lexicons and writes `reports/dry-run.md` and `reports/dry-run.json`.
 * Converted records are not written anywhere.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { migrate, type Migration } from '../src/migrate.ts';
import {
	countNodes,
	PAGE_BUDGET,
	recordBytes,
	validateRecord,
	withinBudget
} from '../src/validate.ts';
import { handleOf, listRepos, readRepo, SNAPSHOT } from './snapshot.ts';

interface RepoResult {
	did: string;
	handle?: string;
	pages: number;
	nodes: number;
	bytes: number;
	sections: number;
	legacy: { cards: number; sections: number; nodes: number; pages: number };
	todo: number;
	notes: string[];
	score: number;
}

const count = (map: Map<string, number>, key: string, by = 1) =>
	map.set(key, (map.get(key) ?? 0) + by);
const top = (map: Map<string, number>) => [...map.entries()].sort((a, b) => b[1] - a[1]);

const dids = listRepos();
const results: RepoResult[] = [];
const failures: { did: string; uri: string; path: string; message: string }[] = [];
const unmapped = new Map<string, number>();
const todoKinds = new Map<string, number>();
const noteKinds = new Map<string, number>();
const contentTypes = new Map<string, number>();
const pageSizes: { did: string; uri: string; bytes: number; nodes: number }[] = [];
let overBudget = 0;
let scanned = 0;
let legacyRecords = 0;
let nonDeterministic = 0;
/** Records dropped on purpose (decisions 55–56), listed one by one. */
const dropped: { what: string; uri: string; handle?: string }[] = [];

function tally(nodes: NonNullable<Migration['pages'][number]['value']['sections']>): void {
	for (const node of nodes) {
		const type = (node.content as { $type?: string } | undefined)?.$type;
		count(contentTypes, type ?? `(container: ${(node.layout as { $type?: string })?.$type})`);
		if (node.children) tally(node.children);
	}
}

for (const did of dids) {
	scanned++;
	const repo = readRepo(did);
	const legacy = {
		cards: repo.cards!.length,
		sections: repo.sections!.length,
		nodes: repo.nodes!.length,
		pages: repo.pages!.length
	};
	legacyRecords += legacy.cards + legacy.sections + legacy.nodes + legacy.pages;
	const result = migrate(repo);
	if (!result) continue;
	if (JSON.stringify(result) !== JSON.stringify(migrate(readRepo(did)))) nonDeterministic++;

	for (const record of [...result.pages, result.site]) {
		for (const issue of validateRecord(record.value)) {
			failures.push({ did, uri: record.uri, ...issue });
		}
	}
	for (const entry of result.unmapped) count(unmapped, entry.cardType);
	for (const entry of result.todo) count(todoKinds, entry.kind);
	for (const note of result.notes) {
		const what = /^(secret image|hero section) dropped/.exec(note.message)?.[1];
		if (!what) continue;
		const collection = what === 'hero section' ? 'app.blento.section' : 'app.blento.card';
		dropped.push({ what, uri: `at://${did}/${collection}/${note.node}`, handle: handleOf(did) });
	}
	for (const note of result.notes) {
		count(
			noteKinds,
			note.message
				.replace(/\((?!decision)[^)]*\); /, '')
				.replace(/unknown section type \S+/, 'unknown section type')
		);
	}

	let nodes = 0;
	let bytes = 0;
	let sections = 0;
	for (const page of result.pages) {
		const size = {
			did,
			uri: page.uri,
			bytes: recordBytes(page.value),
			nodes: countNodes(page.value)
		};
		pageSizes.push(size);
		if (!withinBudget(page.value)) overBudget++;
		nodes += size.nodes;
		bytes = Math.max(bytes, size.bytes);
		sections += page.value.sections?.length ?? 0;
		tally(page.value.sections ?? []);
	}
	const notes = [
		...new Set(result.notes.map((note) => note.message.replace(/ \((?!decision)[^)]*\)/, '')))
	];
	results.push({
		did,
		handle: handleOf(did),
		pages: result.pages.length,
		nodes,
		bytes,
		sections,
		legacy,
		todo: result.todo.length,
		notes,
		// "Tricky": more than one page or section, experimental node records, lossy notes, size.
		score:
			(result.pages.length - 1) * 5 +
			Math.max(0, sections - result.pages.length * 2) * 2 +
			(legacy.nodes > 0 ? 8 : 0) +
			notes.length * 3 +
			Math.floor(bytes / 10_000) +
			(result.pages.some((page) => !page.value.sections?.some((s) => s.id === 'profile')) ? 1 : 0)
	});
}

pageSizes.sort((a, b) => b.bytes - a.bytes);
const byNodes = [...pageSizes].sort((a, b) => b.nodes - a.nodes);
const percentile = (p: number) => pageSizes[Math.floor((1 - p) * (pageSizes.length - 1))];
const tricky = [...results].sort((a, b) => b.score - a.score).slice(0, 10);

const summary = {
	snapshot: SNAPSHOT,
	repositoriesScanned: scanned,
	legacyRecords,
	repositoriesConverted: results.length,
	pages: pageSizes.length,
	nodes: results.reduce((sum, r) => sum + r.nodes, 0),
	validationFailures: failures.length,
	unmappedCardTypes: Object.fromEntries(unmapped),
	nonDeterministic,
	largestPageByBytes: pageSizes[0],
	largestPageByNodes: byNodes[0],
	pageBytes: { median: percentile(0.5).bytes, p99: percentile(0.99).bytes },
	pagesOver: {
		'50 kB': pageSizes.filter((p) => p.bytes > 50_000).length,
		'100 kB': pageSizes.filter((p) => p.bytes > 100_000).length,
		'150 kB': pageSizes.filter((p) => p.bytes > 150_000).length,
		'1 MB': pageSizes.filter((p) => p.bytes > 1_000_000).length
	},
	pagesOverBudget: overBudget,
	todo: Object.fromEntries(todoKinds),
	dropped: dropped.length,
	notes: Object.fromEntries(top(noteKinds)),
	contentTypes: Object.fromEntries(top(contentTypes)),
	tricky
};

const here = (file: string) => fileURLToPath(new URL(`../reports/${file}`, import.meta.url));
writeFileSync(
	here('dry-run.json'),
	JSON.stringify({ ...summary, failures: failures.slice(0, 200) }, null, '\t') + '\n'
);

const kb = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`;
const who = (r: { did: string; handle?: string }) => r.handle ?? r.did;
const lines = [
	'# Migration dry run',
	'',
	`Mapping \`src/migrate.ts\` over every repository in the 8 Nov 2026 snapshot. Nothing was written to a PDS.`,
	'',
	'| | |',
	'| --- | ---: |',
	`| Repositories scanned | ${scanned} |`,
	`| Legacy Blento records read (cards, sections, nodes, pages) | ${legacyRecords} |`,
	`| Repositories converted (any legacy record) | ${results.length} |`,
	`| Pages written | ${pageSizes.length} |`,
	`| Nodes written | ${summary.nodes} |`,
	`| Records failing validation | ${failures.length} |`,
	`| Unmapped card types | ${unmapped.size} |`,
	`| Repositories whose second run differed | ${nonDeterministic} |`,
	'',
	'## Page size',
	'',
	`- Largest page: ${kb(pageSizes[0].bytes)} with ${pageSizes[0].nodes} nodes (${who({ did: pageSizes[0].did, handle: handleOf(pageSizes[0].did) })}).`,
	`- Most nodes: ${byNodes[0].nodes} in ${kb(byNodes[0].bytes)} (${who({ did: byNodes[0].did, handle: handleOf(byNodes[0].did) })}).`,
	`- Median page ${kb(summary.pageBytes.median)}, 99th percentile ${kb(summary.pageBytes.p99)}.`,
	`- Pages over 50 kB: ${summary.pagesOver['50 kB']}; over 100 kB: ${summary.pagesOver['100 kB']}; over 150 kB: ${summary.pagesOver['150 kB']}; over 1 MB: ${summary.pagesOver['1 MB']}.`,
	`- The reference PDS accepts 1,000,000 bytes of JSON per \`putRecord\`. Budget in this package: ${PAGE_BUDGET.bytes / 1000} kB and ${PAGE_BUDGET.nodes} nodes per page; pages over it: ${overBudget}.`,
	'',
	'## Left for the write step',
	'',
	...top(todoKinds).map(([kind, n]) => `- \`${kind}\`: ${n}`),
	'',
	'## Not carried over exactly',
	'',
	...top(noteKinds).map(([message, n]) => `- ${n} × ${message}`),
	'',
	'## Dropped (decisions 55–56)',
	'',
	'Hero sections (their cards stay, in a grid of their own) and secret images (the image must not',
	'become visible). Card records keep their record key as node id.',
	'',
	...dropped
		.sort((a, b) => a.what.localeCompare(b.what) || a.uri.localeCompare(b.uri))
		.map((entry) => `- ${entry.what}: ${entry.handle ?? '–'}, \`${entry.uri}\``),
	'',
	'## Content written',
	'',
	'| Content | Nodes |',
	'| --- | ---: |',
	...top(contentTypes).map(([type, n]) => `| \`${type}\` | ${n} |`),
	'',
	'## The 10 trickiest repositories',
	'',
	'| Repository | Legacy records | Result | Notes |',
	'| --- | --- | --- | --- |',
	...tricky.map(
		(r) =>
			`| ${who(r)} | ${r.legacy.cards} cards, ${r.legacy.sections} sections, ${r.legacy.nodes} nodes, ${r.legacy.pages} pages | ${r.pages} page(s), ${r.sections} sections, ${r.nodes} nodes, largest ${kb(r.bytes)}, ${r.todo} to do | ${r.notes.join('; ') || '–'} |`
	),
	''
];
if (failures.length) {
	lines.push('## Validation failures (first 20)', '');
	for (const f of failures.slice(0, 20)) lines.push(`- ${f.uri} \`${f.path}\`: ${f.message}`);
	lines.push('');
}
writeFileSync(here('dry-run.md'), lines.join('\n'));
console.log(JSON.stringify({ ...summary, tricky: undefined, contentTypes: undefined }, null, 1));
if (failures.length) {
	const kinds = new Map<string, number>();
	for (const f of failures)
		count(kinds, `${f.path.replace(/\.\d+/g, '.N')}: ${f.message}`.slice(0, 220));
	console.log(top(kinds).slice(0, 25));
}
if (failures.length || unmapped.size || nonDeterministic) process.exitCode = 1;
