import { expect, test, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'block', reducedMotion: 'no-preference', hasTouch: true });
test.beforeEach(async ({ context, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await context.route('**/*', (route) => {
		const request = route.request();
		return new URL(request.url()).origin === origin &&
			!request.url().includes('umami') &&
			request.method() === 'GET'
			? route.continue()
			: route.abort();
	});
});

const running = (page: Page) =>
	page.evaluate(() => document.getAnimations().filter((a) => a.id === 'preview-entrance').length);

async function open(page: Page, layout: string) {
	await page.goto(`/home-preview?layout=${layout}&theme=Wobbly`, { waitUntil: 'networkidle' });
	await expect(page.locator(`[data-layout-preview="${layout}"]`)).toBeVisible();
}

test('Links deals in order; a live motion preference cancels the deal and subsequent entrances', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 812 });
	await open(page, 'music');
	await page.getByRole('button', { name: /Layout:/ }).tap();
	await expect(page.getByRole('button', { name: 'Music', exact: true })).toBeFocused();
	await page.keyboard.press('ArrowRight');
	const deal = await page.waitForFunction(() => {
		const rows = Array.from(document.querySelectorAll('[data-layout-preview="links"] .row-card'));
		const motions = rows.map((row) => row.getAnimations().find((a) => a.id === 'preview-entrance'));
		if (rows.length === 4 && motions.every(Boolean)) {
			return motions.map((a) => a?.effect?.getTiming().delay);
		}
	});
	expect(await deal.jsonValue()).toEqual([26, 72, 118, 164]);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect.poll(() => running(page), { timeout: 350 }).toBe(0);
	await page.keyboard.press('ArrowRight');
	await expect(page.locator('#preview-cover')).toBeVisible();
	expect(await running(page)).toBe(0);
});

test('a plate below the fold develops once, without replay on scroll-back', async ({ page }) => {
	await page.setViewportSize({ width: 779, height: 560 });
	await open(page, 'carousel');
	const last = page.locator('#preview-mirror');
	await expect(last).not.toBeInViewport();
	await last.evaluate((el) => el.scrollIntoView());
	await page.waitForFunction(() =>
		document
			.getAnimations()
			.some((a) => a.id === 'preview-entrance' && a.effect?.getTiming().duration === 940)
	);
	await expect.poll(() => running(page)).toBe(0);
	await page.evaluate(() => scrollTo(0, 0));
	await expect(last).not.toBeInViewport();
	await last.evaluate((el) => el.scrollIntoView());
	await expect(last).toBeInViewport();
	expect(await running(page)).toBe(0);
});

test('local Preview moves the two halves of the Webspace window together, never the editor', async ({
	page
}) => {
	await open(page, 'webspace');
	await page.getByRole('button', { name: /Edit a copy of/ }).click();
	await expect(page.locator('[data-atmo-site="editor"][data-editing]')).toBeVisible();
	expect(await running(page)).toBe(0);
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	const windows = await page.waitForFunction(() => {
		const frames = document.querySelectorAll(
			'[data-atmo-site="editor"]:not([data-editing]) .section-frame'
		);
		const delays = Array.from(
			frames,
			(frame) =>
				frame
					.getAnimations()
					.find((a) => a.id === 'preview-entrance')
					?.effect?.getTiming().delay
		);
		if (delays.length === 3 && delays.every((delay) => delay !== undefined)) return delays;
	});
	expect(await windows.jsonValue()).toEqual([0, 94, 94]);
});
