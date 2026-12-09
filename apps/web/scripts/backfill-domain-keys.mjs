#!/usr/bin/env node
/**
 * Writes the reverse keys `did:<did>` → domain into `CUSTOM_DOMAINS` for domains activated before
 * page-cache step 5 (src/lib/atmo/store/domains.ts). Reads every `<domain>` → DID key, skips DIDs
 * that already have a reverse key, and writes the rest in one bulk put. Prints the DIDs, so their
 * sites can be rendered again (`POST /api/render/site`).
 *
 *   node scripts/backfill-domain-keys.mjs --local            # the local KV of `wrangler dev`
 *   node scripts/backfill-domain-keys.mjs --remote           # production (atmo-page)
 *   … --dry-run                                              # print, write nothing
 *
 * Run from apps/web. Idempotent. A DID bound to several domains gets the first by name; the
 * script lists those so the right one can be set by hand.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const where = args.includes('--remote') ? '--remote' : args.includes('--local') ? '--local' : '';
if (!where) {
	console.error('Say --local or --remote.');
	process.exit(2);
}
const dryRun = args.includes('--dry-run');
const env = ['--binding', 'CUSTOM_DOMAINS', '--env', 'atmo-page', where];

function wrangler(list) {
	const result = spawnSync('pnpm', ['exec', 'wrangler', ...list], { encoding: 'utf8' });
	if (result.status !== 0) {
		console.error(result.stderr || result.stdout);
		throw new Error(`wrangler ${list.join(' ')} failed`);
	}
	return result.stdout;
}

const keys = JSON.parse(wrangler(['kv', 'key', 'list', ...env])).map((entry) => entry.name);
const domains = keys.filter((key) => !key.startsWith('did:')).sort();
const reverse = new Set(keys.filter((key) => key.startsWith('did:')));

const byDid = new Map();
for (const domain of domains) {
	const did = wrangler(['kv', 'key', 'get', domain, ...env, '--text']).trim();
	if (!/^did:(plc|web):/.test(did)) {
		console.warn(`skipped ${domain}: value is not a DID`);
		continue;
	}
	byDid.set(did, [...(byDid.get(did) ?? []), domain]);
}

const writes = [];
for (const [did, list] of byDid) {
	if (list.length > 1) console.warn(`${did} has ${list.length} domains: ${list.join(', ')}`);
	if (reverse.has(`did:${did}`)) continue;
	writes.push({ key: `did:${did}`, value: list[0] });
}

console.log(
	`${domains.length} domains, ${byDid.size} DIDs, ${writes.length} reverse keys to write`
);
for (const write of writes) console.log(`  ${write.key} → ${write.value}`);
if (dryRun || !writes.length) process.exit(0);

const file = join(mkdtempSync(join(tmpdir(), 'domain-keys-')), 'keys.json');
writeFileSync(file, JSON.stringify(writes));
wrangler(['kv', 'bulk', 'put', file, ...env]);
console.log(`written. Render these sites again (POST /api/render/site, reason "domain"):`);
for (const write of writes) console.log(`  ${write.key.slice(4)}`);
