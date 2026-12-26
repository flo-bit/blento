import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// A fresh Chromium context per guest, no account, Snowglobe, credentials or repo writes.
// Keep this an explicit allowlist: signed-in suites must use playwright.config.ts instead.
const port = process.env.E2E_PORT || '5199';
if (!/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535)
	throw new Error('E2E_PORT must be a non-privileged local port.');
for (const name of ['.dev.vars', '.dev.vars.e2e']) {
	if (existsSync(new URL(name, import.meta.url)))
		throw new Error(`Move apps/web/${name} aside before running the guest browser tests.`);
}
const origin = `http://127.0.0.1:${port}`;
export default defineConfig({
	testDir: './e2e',
	testMatch:
		/\/(homepage|placement|canvas|guest|guest-tabs|drafts|map|map-credits|social|social-defaults|button-defaults|card-keys|sections|community|media|story|studio|page-stickers|typography|compact|feeds|crop|interactions|adjust|appearance|header|clearance|section-style|section-paper|sticker-book|responsive-art|compose|webtile|gestures|corners|plyr|dev-cards|blog-editor|review-[a-z-]+)\.spec\.ts$/,
	workers: 1,
	forbidOnly: !!process.env.CI,
	timeout: 150_000,
	expect: { timeout: 18_000 },
	reporter: 'list',
	use: { baseURL: origin, screenshot: 'only-on-failure', serviceWorkers: 'block' },
	webServer: {
		command: `pnpm exec vite dev --host 127.0.0.1 --port ${port} --strictPort`,
		url: `${origin}/healthz`,
		reuseExistingServer: false,
		timeout: 120_000,
		env: {
			DEV_OAUTH_PORT: port,
			DEV_WRANGLER_CONFIG: 'wrangler.e2e.jsonc',
			PUBLIC_DOMAIN: origin,
			PUBLIC_HOMEPAGE: '1',
			PUBLIC_SUBDOMAINS: 'true',
			PUBLIC_ATMO_WRITE: '0',
			CLIENT_ASSERTION_KEY: ''
		}
	}
});
