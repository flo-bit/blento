/**
 * The check before every atmo.page deploy: builds the checked-out commit, serves it with
 * `wrangler dev --env atmo-page --local` on a local index, and runs the release parity check
 * (content and visual) against https://atmo.page on all sample sites.
 *
 *   pnpm deploy-check            # fast: 1440 light, ~25 min
 *   pnpm deploy-check --full     # 1440 and 390, light and dark, ~50 min
 *   … --new <preview URL>        # check a deployed preview instead of a local build
 *   … --fresh-index              # rebuild the local index from Alluvium first
 *   … --page-store               # serve from the local page store, emptied and filled by this build
 *   … --port 8840 --sites a,b --out <dir> --accepted <file>
 *
 * Exits 1 on a content or visual regression (README, "Deploy check").
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapComplete, jsonOutput } from './index-state.ts';
import { loadSites } from './sites-sample.ts';

const args = process.argv.slice(2);
const flag = (name: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args[index + 1] : undefined;
};
const web = fileURLToPath(new URL('../../apps/web/', import.meta.url));
const harness = fileURLToPath(new URL('./', import.meta.url));
const port = flag('port') ?? '8840';
const preview = flag('new');
const full = args.includes('--full');
const pageStore = args.includes('--page-store');
const renderSecret = randomUUID();

const run = (command: string, list: string[], cwd: string) => {
	console.log(`$ ${command} ${list.join(' ')}`);
	const result = spawnSync(command, list, { cwd, stdio: 'inherit' });
	if (result.status !== 0) throw new Error(`${command} ${list.join(' ')} failed`);
};

/** A local `wrangler` command on `env.atmo-page`; its stdout. */
const wrangler = (list: string[]) => {
	const result = spawnSync('pnpm', ['exec', 'wrangler', ...list, '--local', '--env', 'atmo-page'], {
		cwd: web,
		encoding: 'utf8',
		maxBuffer: 256 * 1024 * 1024
	});
	if (result.status !== 0) throw new Error(`wrangler ${list.join(' ')} failed\n${result.stderr}`);
	return result.stdout;
};

/**
 * Empties the local page store: every key of KV `PAGES` and the tables of `RENDER_DB` (made again
 * on first use). Its copies name the `_app/immutable/*` files of the build that rendered them; a
 * copy from an earlier run's build would load assets this build does not have.
 */
function clearPageStore() {
	const keys = jsonOutput<{ name: string }[]>(
		wrangler(['kv', 'key', 'list', '--binding', 'PAGES'])
	);
	if (!keys) throw new Error('could not list the local PAGES keys');
	if (keys.length) {
		const dir = mkdtempSync(join(tmpdir(), 'deploy-check-'));
		const file = join(dir, 'keys.json');
		writeFileSync(file, JSON.stringify(keys.map((key) => key.name)));
		wrangler(['kv', 'bulk', 'delete', file, '--binding', 'PAGES', '--force']);
		rmSync(dir, { recursive: true });
	}
	wrangler([
		'd1',
		'execute',
		'RENDER_DB',
		'--command',
		'DROP TABLE IF EXISTS render_site; DROP TABLE IF EXISTS render_dep; DROP TABLE IF EXISTS render_state;'
	]);
	console.log(`local page store emptied (${keys.length} PAGES keys, RENDER_DB tables)`);
}

/** Renders the checked sites into the emptied store, one at a time (`/api/render/site`). */
async function fillPageStore(origin: string) {
	const sites = loadSites(flag('sites'), Number(flag('limit') ?? Infinity));
	for (const site of sites) {
		const response = await fetch(`${origin}/api/render/site`, {
			method: 'POST',
			headers: { 'X-Render-Secret': renderSecret, 'content-type': 'application/json' },
			body: JSON.stringify({ did: site.did, reason: 'manual' })
		});
		const result = response.ok ? ((await response.json()) as { outcome: string }) : undefined;
		console.log(`page store: ${site.handle ?? site.did} ${result?.outcome ?? response.status}`);
	}
}

let server: ChildProcess | undefined;
const stop = () => server?.kill('SIGTERM');
process.on('SIGINT', () => {
	stop();
	process.exit(130);
});

/**
 * True when the local index is a complete Alluvium bootstrap. Cards alone are not enough: a
 * `wrangler dev` on an empty index fills it per site (read-through), and such a partial index
 * says "no Blento site" for accounts it never saw (Friends cards then link to bsky.app). Asked
 * through Wrangler, so it is the database `wrangler dev` serves (`env.atmo-page`'s `DB`): the D1
 * directory also holds other databases (OAuth, render store, older index generations).
 */
function indexLoaded(): boolean {
	const result = spawnSync(
		'pnpm',
		[
			'exec',
			'wrangler',
			'd1',
			'execute',
			'DB',
			'--local',
			'--env',
			'atmo-page',
			'--json',
			'--command',
			"SELECT value FROM _contrail_meta WHERE key = 'alluvium_bootstrap'"
		],
		{ cwd: web, encoding: 'utf8' }
	);
	return result.status === 0 && bootstrapComplete(result.stdout);
}

async function serve(): Promise<string> {
	const d1 = `${web}.wrangler/state/v3/d1`;
	// A partial index (filled per site by an earlier `wrangler dev`) cannot be bootstrapped:
	// Alluvium refuses a database with records. Move it aside like `--fresh-index`, with the
	// local KV: loader results cached from the partial index (`card-data:*`, a day with
	// stale-while-revalidate) would show its answers again, e.g. friends without their sites.
	if (existsSync(d1) && (args.includes('--fresh-index') || !indexLoaded())) {
		const stamp = Date.now();
		for (const dir of ['d1', 'kv']) {
			const path = `${web}.wrangler/state/v3/${dir}`;
			if (!existsSync(path)) continue;
			renameSync(path, `${path}.${stamp}`);
			console.log(`local ${dir} moved aside to ${path}.${stamp}`);
		}
	}
	if (!indexLoaded()) {
		// A local D1 only: `contrail backfill` without `--remote` never touches a remote database.
		run('pnpm', ['exec', 'contrail', 'backfill', '--alluvium', '--env', 'atmo-page'], web);
	}
	run('pnpm', ['build'], web);
	if (pageStore) clearPageStore();
	const origin = `http://127.0.0.1:${port}`;
	server = spawn(
		'pnpm',
		[
			'exec',
			'wrangler',
			'dev',
			'--env',
			'atmo-page',
			'--local',
			'--ip',
			'127.0.0.1',
			'--port',
			port,
			// The page store's read side (apps/web/src/lib/atmo/store/serve.ts) is on in
			// wrangler.jsonc. Off here unless --page-store: the local store may hold copies of
			// another build, whose `_app/immutable/*` files this build does not have.
			...(pageStore ? ['--var', `RENDER_SECRET:${renderSecret}`] : ['--var', 'PAGE_STORE:'])
		],
		{ cwd: web, stdio: ['ignore', 'inherit', 'inherit'] }
	);
	for (let attempt = 0; attempt < 120; attempt++) {
		await new Promise((done) => setTimeout(done, 1000));
		const ok = await fetch(`${origin}/healthz`)
			.then((response) => response.ok)
			.catch(() => false);
		if (!ok) continue;
		if (pageStore) await fillPageStore(origin);
		return origin;
	}
	throw new Error(`wrangler dev did not answer on ${origin}`);
}

let code = 1;
try {
	const candidate = preview ?? (await serve());
	const pass = ['sites', 'out', 'accepted', 'limit'].flatMap((name) =>
		flag(name) ? [`--${name}`, flag(name)!] : []
	);
	const result = spawnSync(
		'pnpm',
		[
			'exec',
			'tsx',
			'live-parity.ts',
			'--new',
			candidate,
			'--old',
			'https://atmo.page',
			...(full ? [] : ['--fast']),
			'--fail-unused',
			...pass
		],
		{ cwd: harness, stdio: 'inherit' }
	);
	code = result.status ?? 1;
} finally {
	stop();
}
process.exit(code);
