#!/usr/bin/env node
/**
 * Uploads this build's `_app/immutable/*` to the R2 bucket `atmo-page-assets`, the asset archive
 * of the page store (planning/page-cache.md §9, src/lib/atmo/store/asset-archive.ts). Stored
 * pages name the files of the build that rendered them; the Worker serves a file the current
 * build does not have from this bucket. Run after `pnpm build`, before `wrangler deploy`.
 *
 *   node scripts/archive-assets.mjs --remote     # production (docs/deploy-atmo-page.md)
 *   node scripts/archive-assets.mjs --local      # the local R2 of `wrangler dev --env atmo-page`
 *
 * Every file is uploaded again on each deploy: the bucket's lifecycle rule deletes objects 30 days
 * after their last upload, so files the current build still uses never expire. File names carry
 * a content hash, so an upload never changes what a name serves.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUCKET = 'atmo-page-assets';
const args = process.argv.slice(2);
const where = args.includes('--remote') ? '--remote' : args.includes('--local') ? '--local' : '';
if (!where) {
	console.error('Say --local or --remote.');
	process.exit(2);
}
const root = fileURLToPath(new URL('../.svelte-kit/cloudflare/', import.meta.url));
const dir = join(root, '_app/immutable');
try {
	statSync(dir);
} catch {
	console.error(`${dir} is missing: run pnpm build first.`);
	process.exit(1);
}

const files = readdirSync(dir, { recursive: true, encoding: 'utf8' })
	.map((file) => join(dir, file))
	.filter((file) => statSync(file).isFile());
const list = files.map((file) => ({ key: relative(root, file).split('\\').join('/'), file }));
const bytes = files.reduce((sum, file) => sum + statSync(file).size, 0);
console.log(`archive-assets: ${list.length} files, ${(bytes / 1e6).toFixed(1)} MB → ${BUCKET}`);

const listFile = join(mkdtempSync(join(tmpdir(), 'archive-assets-')), 'files.json');
writeFileSync(listFile, JSON.stringify(list));
const result = spawnSync(
	'pnpm',
	[
		'exec',
		'wrangler',
		'r2',
		'bulk',
		'put',
		BUCKET,
		'--filename',
		listFile,
		'--env',
		'atmo-page',
		where,
		'--force'
	],
	{ stdio: 'inherit' }
);
process.exit(result.status ?? 1);
