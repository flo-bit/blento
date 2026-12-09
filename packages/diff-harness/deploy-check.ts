/**
 * The check before every atmo.page deploy: builds the checked-out commit, serves it with
 * `wrangler dev --env atmo-page --local` on a local index, and runs the release parity check
 * (content and visual) against https://atmo.page on all sample sites.
 *
 *   pnpm deploy-check            # fast: 1440 light, ~25 min
 *   pnpm deploy-check --full     # 1440 and 390, light and dark, ~50 min
 *   … --new <preview URL>        # check a deployed preview instead of a local build
 *   … --fresh-index              # rebuild the local index from Alluvium first
 *   … --port 8840 --sites a,b --out <dir> --accepted <file>
 *   PAGE_STORE=1 pnpm deploy-check   # serve from the local page store (fill it first:
 *                                    # POST /api/render/all, docs/deploy-atmo-page.md)
 *
 * Exits 1 on a content or visual regression (README, "Deploy check").
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, readdirSync, renameSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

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

const run = (command: string, list: string[], cwd: string) => {
	console.log(`$ ${command} ${list.join(' ')}`);
	const result = spawnSync(command, list, { cwd, stdio: 'inherit' });
	if (result.status !== 0) throw new Error(`${command} ${list.join(' ')} failed`);
};

let server: ChildProcess | undefined;
const stop = () => server?.kill('SIGTERM');
process.on('SIGINT', () => {
	stop();
	process.exit(130);
});

/**
 * True when the local index is a complete Alluvium bootstrap. Cards alone are not enough: a
 * `wrangler dev` on an empty index fills it per site (read-through), and such a partial index
 * says "no Blento site" for accounts it never saw (Friends cards then link to bsky.app). The D1
 * directory alone says nothing either: build and tests create an empty `metadata.sqlite`.
 */
function indexLoaded(d1: string): boolean {
	if (!existsSync(d1)) return false;
	const files = readdirSync(d1, { recursive: true, encoding: 'utf8' }).filter(
		(file) => file.endsWith('.sqlite') && !file.endsWith('metadata.sqlite')
	);
	for (const file of files) {
		try {
			const db = new DatabaseSync(`${d1}/${file}`, { readOnly: true });
			const row = db
				.prepare("SELECT value FROM _contrail_meta WHERE key = 'alluvium_bootstrap'")
				.get() as { value: string } | undefined;
			db.close();
			if (row && JSON.parse(row.value).phase === 'complete') return true;
		} catch {
			// another database of the Worker (OAuth, render store)
		}
	}
	return false;
}

async function serve(): Promise<string> {
	const d1 = `${web}.wrangler/state/v3/d1`;
	// A partial index (filled per site by an earlier `wrangler dev`) cannot be bootstrapped:
	// Alluvium refuses a database with records. Move it aside like `--fresh-index`, with the
	// local KV: loader results cached from the partial index (`card-data:*`, a day with
	// stale-while-revalidate) would show its answers again, e.g. friends without their sites.
	if ((args.includes('--fresh-index') || !indexLoaded(d1)) && existsSync(d1)) {
		const stamp = Date.now();
		for (const dir of ['d1', 'kv']) {
			const path = `${web}.wrangler/state/v3/${dir}`;
			if (!existsSync(path)) continue;
			renameSync(path, `${path}.${stamp}`);
			console.log(`local ${dir} moved aside to ${path}.${stamp}`);
		}
	}
	if (!indexLoaded(d1)) {
		// A local D1 only: `contrail backfill` without `--remote` never touches a remote database.
		run('pnpm', ['exec', 'contrail', 'backfill', '--alluvium', '--env', 'atmo-page'], web);
	}
	run('pnpm', ['build'], web);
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
			// The page store's read side (apps/web/src/lib/atmo/store/serve.ts), off by default.
			...(process.env.PAGE_STORE ? ['--var', `PAGE_STORE:${process.env.PAGE_STORE}`] : [])
		],
		{ cwd: web, stdio: ['ignore', 'inherit', 'inherit'] }
	);
	for (let attempt = 0; attempt < 120; attempt++) {
		await new Promise((done) => setTimeout(done, 1000));
		const ok = await fetch(`${origin}/healthz`)
			.then((response) => response.ok)
			.catch(() => false);
		if (ok) return origin;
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
