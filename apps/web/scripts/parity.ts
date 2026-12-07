/**
 * Parity check for the page.atmo renderer (docs/phase-2.md): renders each site with the previous
 * renderer (`/<handle>`, needs PUBLIC_LEGACY_VIEW=1) and the new one (`/p/<handle>`) from the
 * same dev server, and compares screenshots and computed styles of every card.
 *
 *   PUBLIC_LEGACY_VIEW=1 pnpm dev --port 5191
 *   pnpm exec tsx scripts/parity.ts --out <dir> [--origin http://127.0.0.1:5191] handle…
 *
 * Before/after a change to the new renderer: `--new-only` records only `/p/<handle>` (screenshots
 * and `<handle>.<view>.json`); `--against <dir>` compares it with such a recording instead.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { compare, snapshot, type Snapshot } from './parity-snapshot.ts';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args.splice(index, 2)[1] : fallback;
};
const origin = flag('origin', 'http://127.0.0.1:5191');
const out = flag('out', 'parity');
const against = flag('against', '');
const newOnly = args.includes('--new-only') || !!against;
const handles = args.filter((arg) => arg !== '--new-only');

async function capture(page: Page, url: string, file: string): Promise<Snapshot | undefined> {
	const errors: string[] = [];
	const onError = (error: Error) => errors.push(error.message);
	page.on('pageerror', onError);
	try {
		const response = await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
		if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
		// Cards that poll never go idle; give the page a moment and move on.
		await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
		// Freeze what moves, so two screenshots of the same page are the same.
		await page.addStyleTag({
			content:
				'*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' +
				'video,canvas,iframe,.maplibregl-map{visibility:hidden!important}'
		});
		page.setDefaultTimeout(30_000);
		await page.evaluate(async () => {
			for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
				scrollTo(0, y);
				await new Promise((done) => setTimeout(done, 60));
			}
			scrollTo(0, 0);
			await Promise.race([
				Promise.all(
					[...document.images].map((image) =>
						image.complete
							? undefined
							: new Promise((done) => (image.onload = image.onerror = done))
					)
				),
				new Promise((done) => setTimeout(done, 5000))
			]);
		});
		await page.waitForTimeout(500);
		await page.screenshot({ path: file, fullPage: true, timeout: 20_000 });
		return await snapshot(page, errors);
	} catch (error) {
		console.error(`  ${url}: ${(error as Error).message}`);
		return undefined;
	} finally {
		page.off('pageerror', onError);
	}
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const results: Record<string, Record<string, string[] | string>> = {};
const views = {
	wide: { width: 1440, height: 900 },
	narrow: { width: 390, height: 844 }
} as const;
for (const handle of handles) {
	results[handle] = {};
	for (const [name, viewport] of Object.entries(views)) {
		for (const scheme of name === 'wide' ? (['light', 'dark'] as const) : (['light'] as const)) {
			const key = `${name}-${scheme}`;
			const context = await browser.newContext({
				viewport,
				colorScheme: scheme,
				reducedMotion: 'reduce'
			});
			// tsx wraps named functions in `__name(…)`; the page needs it for `evaluate` callbacks.
			await context.addInitScript('globalThis.__name = (fn) => fn');
			const page = await context.newPage();
			const file = (side: string) => `${out}/${handle}.${key}.${side}.png`;
			const recorded = `${against}/${handle}.${key}.json`;
			const before = !newOnly
				? await capture(page, `${origin}/${handle}`, file('old'))
				: against && existsSync(recorded)
					? (JSON.parse(readFileSync(recorded, 'utf8')) as Snapshot)
					: undefined;
			const after = await capture(page, `${origin}/p/${handle}`, file('new'));
			if (after && newOnly) writeFileSync(`${out}/${handle}.${key}.json`, JSON.stringify(after));
			results[handle][key] =
				newOnly && !against
					? after
						? []
						: 'failed to load'
					: before && after
						? compare(before, after)
						: 'failed to load';
			await context.close();
			const result = results[handle][key];
			console.log(`${handle} ${key}: ${Array.isArray(result) ? result.length : result}`);
			writeFileSync(`${out}/results.json`, JSON.stringify(results, null, '\t'));
		}
	}
}
await browser.close();
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, '\t'));
