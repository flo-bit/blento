/**
 * The app for the fixture baselines (`baselines/README.md`): the fixture network
 * (`scripts/fixture-pds.ts`) and `vite dev` reading from it, with no other network.
 *
 * - Every public URL the app reads (PLC, handle resolver, AppView, image CDN, DNS over HTTPS)
 *   points at the fixture server.
 * - Every other request from the server goes through a proxy that does not exist, so it fails and
 *   the cards fall back to their stored text (API sources, link previews).
 * - `THEME_PREVIEW=1`: `?preset=<id>` renders a page in another preset.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../', import.meta.url));
for (const name of ['.dev.vars', '.dev.vars.e2e']) {
	if (existsSync(`${web}/${name}`))
		throw new Error(`Move apps/web/${name} aside: the baselines must not load other settings.`);
}
const port = process.env.BASELINE_PORT || '5188';
const fixturePort = process.env.BASELINE_FIXTURE_PORT || '5189';
const fixture = `http://127.0.0.1:${fixturePort}`;
// Only what a shell needs; nothing from a developer's environment reaches the app.
const base = Object.fromEntries(
	['PATH', 'HOME', 'TMPDIR', 'LANG', 'CI', 'npm_config_user_agent'].flatMap((key) =>
		process.env[key] ? [[key, process.env[key]]] : []
	)
);
const children = [
	spawn('pnpm', ['exec', 'tsx', 'scripts/fixture-pds.ts'], {
		cwd: web,
		env: { ...base, FIXTURE_PORT: fixturePort },
		stdio: 'inherit'
	}),
	spawn('pnpm', ['exec', 'vite', 'dev', '--port', port, '--strictPort'], {
		cwd: web,
		env: {
			...base,
			TZ: 'UTC',
			DEV_WRANGLER_CONFIG: 'wrangler.e2e.jsonc',
			CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true',
			PUBLIC_DOMAIN: `http://127.0.0.1:${port}`,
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
		},
		stdio: 'inherit'
	})
];
const stop = (signal) => children.forEach((child) => child.kill(signal));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => stop(signal));
for (const child of children) {
	child.on('exit', (code) => {
		stop('SIGTERM');
		process.exitCode = code ?? 1;
	});
}
