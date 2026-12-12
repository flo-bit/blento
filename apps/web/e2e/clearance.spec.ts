import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	await page.goto('/edit/try');
	await expect(page.locator('[data-atmo-first-page][data-ready]')).toBeVisible({ timeout: 60000 });
});

test('a right-edge palette keeps the actual card visible', async ({ page }, info) => {
	await page.setViewportSize({ width: 1200, height: 760 });
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await button('Start editing').click();
	await button('Add').click();
	await button('Card').click();
	await button('Clock').click();
	const clock = page.locator('[data-node][aria-label=Clock]');
	for (let i = 0; i < 6; i++) await clock.press('ArrowRight');
	await clock.locator('[data-settings-button]').click();
	const panel = page.getByRole('dialog');
	await panel.getByRole('radio', { name: 'Custom' }).click();
	await panel.locator('label[title=orange]').click();
	await expect
		.poll(async () => {
			const r = (await panel.boundingBox())!;
			return r.x + r.width;
		})
		.toBeLessThan((await clock.boundingBox())!.x);
	await page.screenshot({ path: info.outputPath('right-edge.png') });
});

test.describe('small phone', () => {
	test.use({
		viewport: { width: 320, height: 568 },
		hasTouch: true,
		isMobile: true,
		colorScheme: 'dark'
	});
	test('the sheet follows a raised keyboard but not browser zoom', async ({ page }) => {
		await page.getByRole('button', { name: /^Links/ }).tap();
		await page.getByRole('button', { name: 'Start editing' }).tap();
		await page.getByRole('button', { name: 'Add link', exact: true }).tap();
		const panel = page.getByRole('dialog');
		await panel.getByLabel('URL').focus();
		const fit = async (scale: number) =>
			page.evaluate((scale) => {
				const viewport = window.visualViewport!;
				Object.defineProperties(viewport, {
					height: { configurable: true, value: 310 },
					scale: { configurable: true, value: scale }
				});
				viewport.dispatchEvent(new Event('resize'));
			}, scale);
		await fit(1);
		await expect
			.poll(async () => {
				const r = (await panel.boundingBox())!;
				return Math.round(r.y + r.height);
			})
			.toBe(310);
		await fit(1.5);
		await expect
			.poll(async () => {
				const r = (await panel.boundingBox())!;
				return Math.round(r.y + r.height);
			})
			.toBe(568);
	});
	test('Add makes room for a row action after partial scroll and remains tappable', async ({
		page
	}, info) => {
		const button = (name: string) => page.getByRole('button', { name, exact: true });
		await page.getByRole('button', { name: /^Links/ }).tap();
		await button('Start editing').tap();
		for (let i = 0; i < 5; i++) {
			await button('Add a card').tap();
			await page.getByRole('dialog').getByRole('button', { name: 'Clock', exact: true }).tap();
		}
		const target = page.locator('[data-settings-button]');
		await target.evaluate((el) => {
			const r = el.getBoundingClientRect();
			window.scrollBy({ top: r.top + r.height / 2 - (innerHeight - 38), behavior: 'instant' });
		});
		await expect
			.poll(() =>
				target.evaluate((el) => {
					const r = el.getBoundingClientRect();
					return Math.abs(r.top + r.height / 2 - (innerHeight - 38));
				})
			)
			.toBeLessThan(3);
		await expect
			.poll(() =>
				target.evaluate((el) => {
					const r = el.getBoundingClientRect();
					return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
				})
			)
			.toBe(true);
		await page.screenshot({ path: info.outputPath('narrow.png') });
		await target.tap({ timeout: 2500 });
		await expect(page.getByRole('dialog')).toBeVisible();
		await button('Close dialog').tap();
		await button('Add').tap();
		await expect(button('Sticker')).toBeInViewport();
		await button('Close').tap();
	});
});
