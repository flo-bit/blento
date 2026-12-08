import { defineConfig, devices } from '@playwright/test';

// E2E_PORT: another port than 5187, for a second suite on the same machine (e2e/server.mjs).
const origin = `http://127.0.0.1:${process.env.E2E_PORT || '5187'}`;

export default defineConfig({
	testDir: './e2e',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	timeout: 90_000,
	expect: { timeout: 15_000 },
	forbidOnly: !!process.env.CI,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: origin,
		// Scoped to disposable browser contexts, for Snowglobe's local CA. Node uses
		// NODE_EXTRA_CA_CERTS via snowglobe run; TLS verification is never disabled there.
		ignoreHTTPSErrors: true,
		proxy: process.env.E2E_PROXY
			? { server: process.env.E2E_PROXY, bypass: '127.0.0.1,localhost' }
			: undefined,
		locale: 'en-US',
		timezoneId: 'UTC',
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		...devices['Desktop Chrome'],
		launchOptions: { args: ['--enable-unsafe-swiftshader'] }
	},
	webServer: {
		command: 'node e2e/server.mjs',
		url: `${origin}/healthz`,
		reuseExistingServer: false,
		timeout: 120_000
	}
});
