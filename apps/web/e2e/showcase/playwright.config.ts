import { defineConfig } from '@playwright/test';

// Deliberately opt-in: no app launch, persistent profile, storageState or auth setup.
export default defineConfig({
	testDir: '.',
	testMatch: /showcase\.run\.ts$/,
	workers: 1,
	outputDir: '/tmp/apcreative-showcase-results',
	use: { browserName: 'chromium', actionTimeout: 10000 }
});
