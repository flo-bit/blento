#!/usr/bin/env node
/**
 * Read-only HTTP checks of atmo.page after a deploy (docs/deploy-atmo-page.md, "Continuous
 * deployment"): GET requests only, no cookies, no writes.
 *
 *   node scripts/smoke-atmo-page.mjs                       # https://atmo.page
 *   node scripts/smoke-atmo-page.mjs http://localhost:8787 # another origin
 */
import { fileURLToPath } from 'node:url';

export const CHECKS = [
	{ name: 'health', path: '/healthz', status: 200 },
	{ name: 'home', path: '/', status: 200, html: true },
	{ name: 'editor', path: '/edit/try', status: 200, html: true },
	{ name: 'published page', path: '/p/flo-bit.dev', status: 200, html: true },
	{ name: 'missing page', path: '/p/flo-bit.dev/deploy-smoke-no-such-page', status: 404 }
];

/** One check: undefined when it passes, else what was wrong. */
async function failure(base, check, fetcher) {
	try {
		const response = await fetcher(new URL(check.path, base), {
			redirect: 'manual',
			headers: { 'user-agent': 'atmo-page-deploy-smoke' },
			signal: AbortSignal.timeout(30_000)
		});
		await response.body?.cancel();
		if (response.status !== check.status) return `HTTP ${response.status}, not ${check.status}`;
		const type = response.headers.get('content-type') ?? '';
		if (check.html && !type.includes('text/html')) return `content-type ${type || 'missing'}`;
	} catch (error) {
		return String(error?.message ?? error);
	}
}

/**
 * Runs every check; a failing one is tried again (a new version takes a moment to reach every
 * edge). Returns the failures, empty when all passed.
 */
export async function smoke(base, options = {}) {
	const { fetcher = fetch, attempts = 5, waitMs = 5000, log = console.log } = options;
	const failures = [];
	for (const check of CHECKS) {
		let problem;
		for (let attempt = 1; attempt <= attempts; attempt++) {
			problem = await failure(base, check, fetcher);
			if (!problem) break;
			if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, waitMs));
		}
		log(
			`smoke ${problem ? 'FAIL' : 'ok  '} ${check.name} ${check.path}${problem ? `: ${problem}` : ''}`
		);
		if (problem) failures.push(`${check.name} ${check.path}: ${problem}`);
	}
	return failures;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const failures = await smoke(process.argv[2] ?? 'https://atmo.page');
	if (failures.length) {
		console.error(`smoke: ${failures.length} of ${CHECKS.length} checks failed`);
		process.exit(1);
	}
}
