/** Screenshots of pages: `tsx scripts/shots.ts --out <dir> [--origin …] name=path …` */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args.splice(index, 2)[1] : fallback;
};
const origin = flag('origin', 'http://127.0.0.1:5191');
const out = flag('out', 'shots');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
for (const [suffix, viewport] of [
	['', { width: 1440, height: 900 }],
	['-narrow', { width: 390, height: 844 }]
] as const) {
	const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
	const page = await context.newPage();
	for (const entry of args) {
		const [name, path] = entry.split('=');
		const errors: string[] = [];
		page.removeAllListeners('pageerror');
		page.on('pageerror', (error) => errors.push(error.message));
		const response = await page.goto(origin + path, { waitUntil: 'load', timeout: 60_000 });
		await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
		await page.waitForTimeout(800);
		await page.screenshot({ path: `${out}/${name}${suffix}.png`, fullPage: true });
		console.log(`${name}${suffix}: ${response?.status()} ${errors.join(' | ')}`);
	}
	await context.close();
}
await browser.close();
