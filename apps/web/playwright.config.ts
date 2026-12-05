import { defineConfig, devices } from '@playwright/test';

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
		baseURL: 'http://127.0.0.1:5187',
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
		url: 'http://127.0.0.1:5187/healthz',
		reuseExistingServer: false,
		timeout: 120_000
	}
});
