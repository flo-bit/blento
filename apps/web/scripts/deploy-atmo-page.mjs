#!/usr/bin/env node
/**
 * Deploys the built Worker to atmo.page: the deploy command of Workers Builds for `main`
 * (docs/deploy-atmo-page.md, "Continuous deployment"). Only the `atmo-page` environment; the
 * `blento` Worker has its own command (`pnpm run deploy`) and is not touched.
 *
 * Refused before the first step when the environment names another Worker or account.
 * In order, stopping at the first failure:
 * 1. archive this build's assets (stored pages of this build keep their files later),
 * 2. `wrangler deploy --env atmo-page` (secrets stay as they are; vars come from wrangler.jsonc),
 * 3. query-string redaction in the logs,
 * 4. read-only HTTP checks of the live site.
 *
 *   node scripts/deploy-atmo-page.mjs             # Workers Builds, branch main only
 *   node scripts/deploy-atmo-page.mjs --dry-run   # anywhere: prints the steps, bundles, sends nothing
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ENV = 'atmo-page';
const BRANCH = 'main';
const ACCOUNT = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').match(
	/"account_id"\s*:\s*"([^"]+)"/
)?.[1];

/** The commands of a deploy, in order. A dry run only bundles. */
export function deploySteps(dryRun = false) {
	const wrangler = ['pnpm', 'exec', 'wrangler', 'deploy', '--env', ENV];
	if (dryRun) return [{ name: 'bundle', command: [...wrangler, '--dry-run'] }];
	return [
		{ name: 'archive assets', command: ['node', 'scripts/archive-assets.mjs', '--remote'] },
		{ name: 'deploy', command: wrangler },
		{
			name: 'redact query strings',
			command: ['node', 'scripts/redact-worker-logs.mjs'],
			env: { CLOUDFLARE_WORKER_NAME: ENV }
		},
		{ name: 'smoke', command: ['node', 'scripts/smoke-atmo-page.mjs'] }
	];
}

/**
 * Why this run may not deploy, or undefined. Only Workers Builds on `main` deploys, and only to
 * this Worker and account: Wrangler takes `WRANGLER_CI_OVERRIDE_NAME` (set by Workers Builds to
 * the connected Worker) over `--env`, so a build connected to another Worker is refused before
 * anything is sent. `account` is the `account_id` of wrangler.jsonc.
 */
export function refusal(env, dryRun = false, account = ACCOUNT) {
	const name = env.WRANGLER_CI_OVERRIDE_NAME;
	if (name !== undefined && name !== ENV)
		return `WRANGLER_CI_OVERRIDE_NAME is ${name || 'empty'}, not ${ENV}`;
	if (env.CLOUDFLARE_ACCOUNT_ID && account && env.CLOUDFLARE_ACCOUNT_ID !== account)
		return 'CLOUDFLARE_ACCOUNT_ID is not the account of wrangler.jsonc';
	if (dryRun) return;
	if (env.WORKERS_CI !== '1') return 'not a Workers Builds run (use --dry-run locally)';
	if (env.WORKERS_CI_BRANCH !== BRANCH)
		return `branch ${env.WORKERS_CI_BRANCH || 'unknown'} is not ${BRANCH}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const dryRun = process.argv.includes('--dry-run');
	const refused = refusal(process.env, dryRun);
	if (refused) {
		console.error(`deploy-atmo-page: ${refused}`);
		process.exit(2);
	}
	const cwd = fileURLToPath(new URL('..', import.meta.url));
	if (dryRun) {
		for (const step of deploySteps())
			console.log(`deploy-atmo-page: would run (${step.name}) ${step.command.join(' ')}`);
	}
	for (const step of deploySteps(dryRun)) {
		console.log(`deploy-atmo-page: ${step.name}`);
		const [command, ...args] = step.command;
		const result = spawnSync(command, args, {
			cwd,
			stdio: 'inherit',
			env: { ...process.env, ...step.env }
		});
		if (result.status !== 0) {
			console.error(`deploy-atmo-page: ${step.name} failed`);
			process.exit(result.status ?? 1);
		}
	}
}
