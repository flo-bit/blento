/**
 * The app for the fixture baselines (`baselines/README.md`): the fixture network
 * (`scripts/fixture-pds.ts`) and `vite dev` reading from it, with no other network.
 *
 * - Every public URL the app reads (PLC, handle resolver, AppView, image CDN, DNS over HTTPS)
 *   points at the fixture server.
 * - Every other request from the server goes through a proxy that does not exist, so it fails and
 *   the cards fall back to their stored text (API sources, link previews).
 * - `THEME_PREVIEW=1`: `?preset=<id>` renders a page in another preset.
 *
 * Ready (`http://127.0.0.1:<BASELINE_READY_PORT>/`, 200) once every fixture page renders.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../', import.meta.url));
for (const name of ['.dev.vars', '.dev.vars.e2e']) {
	if (existsSync(`${web}/${name}`))
		throw new Error(`Move apps/web/${name} aside: the baselines must not load other settings.`);
}
const port = process.env.BASELINE_PORT || '5188';
const fixturePort = process.env.BASELINE_FIXTURE_PORT || '5189';
const readyPort = process.env.BASELINE_READY_PORT || '5190';
const origin = `http://127.0.0.1:${port}`;
const fixture = `http://127.0.0.1:${fixturePort}`;
const PAGES = [
	'/p/jdhr.tl',
	'/p/mira.example.com',
	'/p/studio.example.com',
	'/p/jonas.example.com',
	'/p/jonas.example.com/about',
	'/p/jonas.example.com/blog',
	'/p/jonas.example.com/blog/3mfxdoc22222a'
];
// Only what a shell needs; nothing from a developer's environment reaches the app.
const base = Object.fromEntries(
	['PATH', 'HOME', 'TMPDIR', 'LANG', 'CI', 'npm_config_user_agent'].flatMap((key) =>
		process.env[key] ? [[key, process.env[key]]] : []
	)
);
const appEnv = {
	...base,
	TZ: 'UTC',
	DEV_WRANGLER_CONFIG: 'wrangler.e2e.jsonc',
	CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true',
	PUBLIC_DOMAIN: origin,
	PUBLIC_HANDLE: 'jdhr.tl',
	PUBLIC_IS_SELFHOSTED: '',
	PUBLIC_PLC_URL: fixture,
	PUBLIC_HANDLE_RESOLVER_URL: fixture,
	PUBLIC_BSKY_API_URL: fixture,
	PUBLIC_CDN_URL: fixture,
	PUBLIC_DOH_URL: `${fixture}/dns-query`,
	THEME_PREVIEW: '1',
	// Port 9 (discard) refuses connections: every request not to 127.0.0.1 fails at once.
	HTTP_PROXY: 'http://127.0.0.1:9',
	HTTPS_PROXY: 'http://127.0.0.1:9',
	NO_PROXY: '127.0.0.1,localhost',
	NODE_USE_ENV_PROXY: '1',
	VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true'
};

// The dead proxy at work: requests to the outside fail, by design. Their log lines (and the
// stack lines after them) are dropped and counted, so a real error stands out.
const NOISE =
	/fetch failed|ECONNREFUSED 127\.0\.0\.1:9|Proxy environment variables detected|Failed to fetch GitHub contributions|^\s*at |^\s*$|^\s*\[cause\]|^\s*\}$|errno:|code: 'ECONNREFUSED'|syscall:|address: '127\.0\.0\.1'|port: 9/;
let dropped = 0;
const filter = (stream, out) => {
	let rest = '';
	stream.on('data', (chunk) => {
		const lines = (rest + chunk).split('\n');
		rest = lines.pop();
		for (const line of lines) {
			if (NOISE.test(line)) dropped++;
			else out.write(line + '\n');
		}
	});
};
setInterval(() => {
	if (dropped)
		console.log(`baselines: ${dropped} log lines of refused outside requests (expected)`);
	dropped = 0;
}, 60_000).unref();

const children = new Set();
const run = (command, args, env) => {
	const child = spawn(command, args, { cwd: web, env, stdio: ['ignore', 'pipe', 'pipe'] });
	filter(child.stdout, process.stdout);
	filter(child.stderr, process.stderr);
	children.add(child);
	child.on('exit', () => children.delete(child));
	return child;
};
const stopAll = () => children.forEach((child) => child.kill('SIGTERM'));
for (const signal of ['SIGTERM', 'SIGINT'])
	process.on(signal, () => {
		stopAll();
		process.exit(0);
	});
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const status = (path) =>
	fetch(origin + path, { signal: AbortSignal.timeout(120_000) })
		.then((response) => response.status)
		.catch(() => 0);

run('pnpm', ['exec', 'tsx', 'scripts/fixture-pds.ts'], { ...base, FIXTURE_PORT: fixturePort });

/**
 * A fresh `vite dev` optimises dependencies as it finds them and reloads its server graph; the
 * card registry's import cycle does not survive that, and the server keeps answering 500 until it
 * restarts. So: start, load every page until no new dependency turns up, and restart once the
 * dependency cache is complete. Returns once every page renders.
 */
async function startApp() {
	for (let attempt = 1; ; attempt++) {
		const vite = run('pnpm', ['exec', 'vite', 'dev', '--port', port, '--strictPort'], appEnv);
		let reloads = 0;
		vite.stdout.on('data', (chunk) => {
			if (/optimized dependencies changed|new dependencies optimized/.test(String(chunk)))
				reloads++;
		});
		while ((await status('/healthz')) !== 200) {
			if (vite.exitCode !== null) throw new Error('vite dev exited');
			await sleep(1000);
		}
		// Load every page until a full pass sees no reload. A server that reloaded at all is
		// restarted (a reload can break the registry after pages already answered 200); a server
		// that did not must render every page.
		for (let pass = 0; pass < 20; pass++) {
			const before = reloads;
			const statuses = [];
			for (const path of PAGES) statuses.push(await status(path));
			await sleep(3000);
			if (reloads !== before) continue;
			if (!reloads && statuses.every((code) => code === 200)) return vite;
			break;
		}
		if (attempt === 3) throw new Error('the fixture pages do not render');
		console.log(
			`baselines: restarting vite dev (${reloads} dependency reloads; the cache is now complete)`
		);
		vite.kill('SIGTERM');
		await new Promise((done) => vite.on('exit', done));
	}
}

try {
	const vite = await startApp();
	vite.on('exit', (code) => {
		stopAll();
		process.exit(code ?? 1);
	});
	createServer((_, response) => response.end('ready')).listen(Number(readyPort), '127.0.0.1');
	console.log(`baselines: ready on ${origin}`);
} catch (error) {
	console.error(error);
	stopAll();
	process.exit(1);
}
