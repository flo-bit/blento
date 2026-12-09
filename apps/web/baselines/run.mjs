/**
 * Runs the fixture baselines with the browser in Playwright's Docker image, so the screenshots
 * are the same on a Mac and in CI (fonts, renderer, CPU architecture).
 *
 *   node baselines/run.mjs                 # compare with screenshots/
 *   node baselines/run.mjs --update        # write screenshots/ from the current rendering
 *   node baselines/run.mjs -g "bento"      # other arguments go to `playwright test`
 *
 * Needs Docker. BASELINE_BROWSER=ws://… uses a browser server that is already running instead.
 */
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../', import.meta.url));
const IMAGE = 'mcr.microsoft.com/playwright:v1.65.2-noble';
const port = process.env.BASELINE_BROWSER_PORT || '3556';
const args = process.argv.slice(2).map((arg) => (arg === '--update' ? '--update-snapshots' : arg));

let container;
let endpoint = process.env.BASELINE_BROWSER;
if (!endpoint) {
	const name = `blento-baselines-${process.pid}`;
	const started = spawnSync(
		'docker',
		[
			'run',
			'-d',
			'--rm',
			'--init',
			'--name',
			name,
			// linux/arm64 everywhere: native on Apple silicon and on CI's ubuntu-24.04-arm runners.
			// An amd64 browser draws some text a pixel apart, and is slow under emulation.
			'--platform',
			'linux/arm64',
			'--add-host=host.docker.internal:host-gateway',
			'-p',
			`127.0.0.1:${port}:${port}`,
			IMAGE,
			'/bin/sh',
			'-c',
			`cd /tmp && npx -y playwright@1.65.2 run-server --port ${port} --host 0.0.0.0`
		],
		{ encoding: 'utf8' }
	);
	if (started.status !== 0) {
		console.error(started.stderr);
		process.exit(1);
	}
	container = name;
	endpoint = `ws://127.0.0.1:${port}/`;
	for (let attempt = 0; ; attempt++) {
		const logs = spawnSync('docker', ['logs', name], { encoding: 'utf8' });
		if (/Listening on/.test(logs.stdout + logs.stderr)) break;
		if (attempt > 120) {
			console.error('the browser container did not start');
			spawnSync('docker', ['rm', '-f', name]);
			process.exit(1);
		}
		await new Promise((done) => setTimeout(done, 1000));
	}
}
const stop = () => container && spawnSync('docker', ['rm', '-f', container], { stdio: 'ignore' });
process.on('SIGINT', () => {
	stop();
	process.exit(130);
});
const child = spawn(
	'pnpm',
	['exec', 'playwright', 'test', '--config', 'baselines/playwright.config.ts', ...args],
	{ cwd: web, stdio: 'inherit', env: { ...process.env, BASELINE_BROWSER: endpoint } }
);
child.on('exit', (code) => {
	stop();
	process.exit(code ?? 1);
});
