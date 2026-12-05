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
		'pnpm',
		'--filter',
		'@blento/web',
		'dev',
		'--port',
		'5187',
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
