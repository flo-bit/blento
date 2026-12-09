import { defineConfig } from '@playwright/test';

// Fixture baselines (README.md here). The browser runs in Playwright's Docker image (same
// fonts and renderer locally and in CI): `run.mjs` starts it and passes its address.
const port = process.env.BASELINE_PORT || '5188';
const origin = `http://127.0.0.1:${port}`;
const browser = process.env.BASELINE_BROWSER;

export default defineConfig({
	testDir: '.',
	testMatch: 'fixtures.spec.ts',
	snapshotPathTemplate: '{testDir}/screenshots/{arg}{ext}',
	outputDir: '../test-results/baselines',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	timeout: 120_000,
	forbidOnly: !!process.env.CI,
	reporter: [['list'], ['html', { open: 'never', outputFolder: '../playwright-report/baselines' }]],
	expect: {
		// Exact: any changed pixel fails (pixelmatch's per-pixel colour threshold stays at its
		// default, so anti-aliasing noise does not count).
		toHaveScreenshot: {
			maxDiffPixels: 0,
			animations: 'disabled',
			caret: 'hide',
			scale: 'css',
			timeout: 60_000
		}
	},
	use: {
		baseURL: origin,
		locale: 'en-US',
		timezoneId: 'UTC',
		reducedMotion: 'reduce',
		trace: 'off',
		connectOptions: browser ? { wsEndpoint: browser, exposeNetwork: '<loopback>' } : undefined
	},
	webServer: {
		command: 'node baselines/server.mjs',
		cwd: '..',
		url: `http://127.0.0.1:${process.env.BASELINE_READY_PORT || '5190'}/`,
		reuseExistingServer: false,
		timeout: 900_000,
		stdout: 'ignore',
		stderr: 'pipe'
	}
});
