/**
 * Fixture baselines: every fixture page in every theme preset, light and dark, desktop and phone,
 * compared pixel for pixel with the committed screenshots in `screenshots/`. No live data: the app
 * reads the fixture network only (server.mjs), the browser reaches nothing but the app and the
 * fixture network (other images become a grey square), and the clock stands still.
 *
 *   node baselines/run.mjs              # compare
 *   node baselines/run.mjs --update     # accept the current rendering as the new baselines
 */
import { expect, test, type BrowserContext, type Frame, type Page } from '@playwright/test';
import { presetIds } from '@atmo-dev/kit/page-theme';

/** The fixture sites of `@atmo-dev/kit/page` (`@atmo-dev/kit/page/fixtures`) and their pages. */
const PAGES = [
	{ name: 'bento', path: '/p/jdhr.tl', maps: [{ id: '3mjkdwu2tskwc', label: 'Chicago' }] },
	{ name: 'links', path: '/p/mira.example.com', scheme: 'light' },
	{ name: 'sections', path: '/p/studio.example.com', scheme: 'dark', maps: [{ id: 'work-3' }] },
	{ name: 'multipage', path: '/p/jonas.example.com' },
	{ name: 'multipage-about', path: '/p/jonas.example.com/about' },
	{ name: 'multipage-blog', path: '/p/jonas.example.com/blog' },
	{ name: 'multipage-post', path: '/p/jonas.example.com/blog/3mfxdoc22222a' }
] as const;
const VIEWPORTS = {
	desktop: { width: 1440, height: 900 },
	phone: { width: 390, height: 844 }
} as const;
/** The clock (and the countdown) at a fixed moment. */
const NOW = new Date('2026-12-01T12:00:00Z');
/** 1×1 grey PNG for images from outside. */
const GREY = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGO4BwAAzADLmNbsLwAAAABJRU5ErkJggg==',
	'base64'
);
const fixture = `http://127.0.0.1:${process.env.BASELINE_FIXTURE_PORT || '5189'}`;

async function settle(page: Page) {
	await page.waitForLoadState('networkidle');
	await page.evaluate(async () => {
		await document.fonts.ready;
		for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
			scrollTo(0, y);
			await new Promise((done) => setTimeout(done, 30));
		}
		scrollTo(0, 0);
		await Promise.all(
			[...document.images].map((image) =>
				image.complete ? undefined : new Promise((done) => (image.onload = image.onerror = done))
			)
		);
	});
	await page.waitForLoadState('networkidle');
}

/** A context that reaches only the app and the fixture network, with the clock stopped. */
async function isolatedContext(
	browser: import('@playwright/test').Browser,
	origin: string,
	viewport: { width: number; height: number }
) {
	const context = await browser.newContext({
		viewport,
		reducedMotion: 'reduce',
		locale: 'en-US',
		timezoneId: 'UTC'
	});
	// No WebGL: maps are masked anyway, and software WebGL makes full-page captures slow.
	await context.addInitScript(() => {
		const getContext = HTMLCanvasElement.prototype.getContext;
		// @ts-expect-error same signature
		HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {
			return /webgl/.test(type) ? null : getContext.call(this, type, ...(rest as []));
		};
	});
	await context.route('**/*', (route) => {
		const url = route.request().url();
		if (url.startsWith(origin) || url.startsWith(fixture) || url.startsWith('data:'))
			return route.continue();
		if (route.request().resourceType() === 'image')
			return route.fulfill({ contentType: 'image/png', body: GREY });
		return route.abort('blockedbyclient');
	});
	await context.clock.setFixedTime(NOW);
	return context;
}

test.beforeAll(async ({ browser, baseURL }) => {
	// The server is warm (server.mjs); the browser side of `vite dev` may still find a dependency
	// on the first loads and reload the page: load each page once before comparing anything.
	test.setTimeout(600_000);
	const context = await isolatedContext(browser, new URL(baseURL!).origin, VIEWPORTS.desktop);
	const page = await context.newPage();
	for (let round = 0; round < 4; round++) {
		let reloads = 0;
		for (const { path } of PAGES) {
			let navigations = 0;
			const count = (frame: Frame) => {
				if (frame === page.mainFrame()) navigations++;
			};
			page.on('framenavigated', count);
			await page.goto(path, { timeout: 120_000 }).catch(() => {});
			await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
			page.off('framenavigated', count);
			reloads += Math.max(0, navigations - 1);
		}
		if (!reloads) break;
	}
	await context.close();
});

for (const preset of presetIds) {
	for (const [width, viewport] of Object.entries(VIEWPORTS)) {
		test.describe(`${preset} ${width}`, () => {
			let context: BrowserContext;
			let page: Page;
			const errors: string[] = [];
			test.beforeAll(async ({ browser, baseURL }) => {
				context = await isolatedContext(browser, new URL(baseURL!).origin, viewport);
				page = await context.newPage();
				page.on('pageerror', (error) => errors.push(error.message));
			});
			test.afterAll(async () => context?.close());

			for (const { name, path, ...site } of PAGES) {
				// Map cards: WebGL is off here, so a map draws nothing worth comparing. The whole card is
				// masked; its cell and label are checked instead.
				const maps: { id: string; label?: string }[] = 'maps' in site ? [...site.maps] : [];
				// A site with a fixed scheme looks the same whatever the system setting: once.
				const schemes = 'scheme' in site ? [site.scheme] : (['light', 'dark'] as const);
				for (const scheme of schemes) {
					test(`${name} ${scheme}`, async () => {
						errors.length = 0;
						await page.emulateMedia({ colorScheme: scheme });
						const response = await page.goto(`${path}?preset=${preset}`);
						expect(response?.status()).toBe(200);
						await settle(page);
						for (const { id, label } of maps) {
							const card = page.locator(`[id="${id}"]`);
							await expect(card, `map card ${id}`).toBeVisible();
							if (label) await expect(card).toContainText(label);
							const box = await card.boundingBox();
							expect(box!.width * box!.height, `map card ${id} size`).toBeGreaterThan(10_000);
						}
						await expect(page).toHaveScreenshot(`${name}.${preset}.${width}-${scheme}.png`, {
							fullPage: true,
							// Drawn in a canvas or by a third party: not the renderer's output.
							mask: [
								page.locator('canvas, iframe, video, .maplibregl-map'),
								...maps.map(({ id }) => page.locator(`[id="${id}"]`))
							]
						});
						expect(errors).toEqual([]);
					});
				}
			}
		});
	}
}
