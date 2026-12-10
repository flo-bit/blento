import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
for (const name of ['.dev.vars', '.dev.vars.e2e']) {
	if (existsSync(`${webRoot}/${name}`)) {
		throw new Error(`Move apps/web/${name} aside: browser tests must not load non-test secrets.`);
	}
}

// E2E_INDEX=1: the app gets a local index database (wrangler.e2e-index.jsonc), for index.spec.ts.
const index = process.env.E2E_INDEX === '1';
// E2E_PORT: another port than 5187, for a second suite on the same machine.
const port = process.env.E2E_PORT || '5187';
// E2E_EDITOR=v3: the v3 editor for the allowlisted accounts (v3.spec.ts), else snowglobe.yml's.
const editor = process.env.E2E_EDITOR;
const env = Object.fromEntries(
	Object.entries(process.env).filter(
		([key]) => !key.startsWith('E2E_') && !key.startsWith('VITEST') && key !== 'NODE_ENV'
	)
);
const child = spawn(
	'pnpm',
	[
		'exec',
		'snowglobe',
		'run',
		'--app',
		'blento',
		'--',
		'env',
		`DEV_OAUTH_PORT=${port}`,
		`PUBLIC_DOMAIN=http://127.0.0.1:${port}`,
		...(index ? ['DEV_WRANGLER_CONFIG=wrangler.e2e-index.jsonc'] : []),
		...(editor ? [`PUBLIC_EDITOR=${editor}`] : []),
		'pnpm',
		'--filter',
		'@blento/web',
		'dev',
		'--port',
		port,
		'--strictPort'
	],
	{ cwd: repoRoot, env: { ...env, CLIENT_ASSERTION_KEY: '' }, stdio: 'inherit' }
);
for (const signal of ['SIGTERM', 'SIGINT']) {
	process.on(signal, () => child.kill(signal));
}
child.on('error', (error) => {
	console.error(error);
	process.exitCode = 1;
});
child.on('exit', (code) => {
	process.exitCode = code ?? 1;
});
