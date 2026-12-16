import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deploySteps, refusal } from './deploy-atmo-page.mjs';
import { CHECKS, smoke } from './smoke-atmo-page.mjs';

const quiet = { waitMs: 0, log: () => {} };
const answer = (status, type = 'text/html') =>
	new Response('', { status, headers: { 'content-type': type } });

test('deploys only from Workers Builds on main', () => {
	assert.match(refusal({}), /Workers Builds/);
	assert.match(refusal({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feature' }), /not main/);
	assert.equal(refusal({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' }), undefined);
	assert.equal(refusal({}, true), undefined);
});

test('another Worker or account in the environment is refused, dry run included', () => {
	const ci = { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' };
	// Wrangler would deploy to this name whatever --env says.
	for (const name of ['blento', 'atmo-page-staging', '']) {
		assert.match(refusal({ ...ci, WRANGLER_CI_OVERRIDE_NAME: name }), /WRANGLER_CI_OVERRIDE_NAME/);
		assert.match(refusal({ WRANGLER_CI_OVERRIDE_NAME: name }, true), /WRANGLER_CI_OVERRIDE_NAME/);
	}
	assert.equal(refusal({ ...ci, WRANGLER_CI_OVERRIDE_NAME: 'atmo-page' }), undefined);
	assert.equal(refusal({ WRANGLER_CI_OVERRIDE_NAME: 'atmo-page' }, true), undefined);
	assert.match(refusal({ ...ci, CLOUDFLARE_ACCOUNT_ID: 'other' }, false, 'mine'), /account/);
	assert.equal(refusal({ ...ci, CLOUDFLARE_ACCOUNT_ID: 'mine' }, false, 'mine'), undefined);
	// The real config: its own account passes.
	assert.equal(
		refusal({ ...ci, CLOUDFLARE_ACCOUNT_ID: '242f122ad08028a25d5429e2b81dbe18' }),
		undefined
	);
});

test('archives before deploying, then redacts and checks; atmo-page only', () => {
	const steps = deploySteps();
	assert.deepEqual(
		steps.map((step) => step.name),
		['archive assets', 'deploy', 'redact query strings', 'smoke']
	);
	assert.deepEqual(steps[1].command.slice(2), ['wrangler', 'deploy', '--env', 'atmo-page']);
	assert.equal(steps[2].env.CLOUDFLARE_WORKER_NAME, 'atmo-page');
});

test('a dry run sends nothing', () => {
	const steps = deploySteps(true);
	assert.equal(steps.length, 1);
	assert.ok(steps[0].command.includes('--dry-run'));
});

test('smoke passes on the expected statuses, 404 included', async () => {
	const seen = [];
	const fetcher = async (url) => {
		seen.push(url.pathname);
		return answer(CHECKS.find((check) => check.path === url.pathname).status);
	};
	assert.deepEqual(await smoke('https://example.test', { ...quiet, fetcher }), []);
	assert.deepEqual(
		seen,
		CHECKS.map((check) => check.path)
	);
});

test('smoke retries, then reports a wrong status, type or network error', async () => {
	let calls = 0;
	const failures = await smoke('https://example.test', {
		...quiet,
		attempts: 2,
		fetcher: async (url) => {
			calls++;
			if (url.pathname === '/') return answer(500);
			if (url.pathname === '/edit/try') return answer(200, 'text/plain');
			if (url.pathname === '/healthz') throw new Error('offline');
			// A missing page that answers 200 is a failure too.
			return answer(200);
		}
	});
	assert.equal(failures.length, 4);
	assert.equal(calls, 2 * 4 + 1);
	assert.match(
		failures.join('\n'),
		/offline[\s\S]*HTTP 500[\s\S]*content-type text\/plain[\s\S]*not 404/
	);
});
