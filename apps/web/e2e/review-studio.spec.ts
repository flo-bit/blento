import { test, expect, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request();
		return request.method() === 'GET' && new URL(request.url()).origin === origin
			? route.continue()
			: route.abort();
	});
	await page.goto('/edit/try');
	await button(page, 'Templates').click({ timeout: 60000 });
	await page.getByRole('button', { name: /^Magazine/ }).click();
	await button(page, 'Start editing').click();
	await expect(page.locator('.studio .thumb')).toHaveCount(4);
});

test('zine: editing the right page and keyboard sorting preserve the original on reload', async ({
	page
}) => {
	const b = (name: string) => button(page, name);
	const studio = page.locator('.studio');
	const paper = studio.locator('[data-sticker-anchor]');
	await expect(studio.locator('.tools button')).toHaveText(['Photo', 'Sticker', 'Text']);
	await b('Page 2').click();
	const right = paper.locator('.stage').nth(1);
	await right.click();
	await expect(b('Page 3')).toHaveAttribute('aria-pressed', 'true');
	const chooser = page.waitForEvent('filechooser');
	await b('Photo').click();
	await (await chooser).setFiles('static/home/up.webp');
	await expect(right.locator('button.object img')).toBeVisible();
	await b('Layer details').click();
	await page.getByLabel('Alt text', { exact: true }).fill('On the right');
	await page.keyboard.press('Escape');
	await b('Page 3').press('Alt+ArrowLeft');
	await expect(b('Page 2')).toHaveAttribute('aria-pressed', 'true');
	await expect(paper.locator('.stage').first().getByAltText('On the right')).toBeVisible();
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await b('Preview').click();
	const reader = page.getByRole('region', { name: 'Zine' });
	await reader.press('ArrowRight');
	const visible = reader.locator('.leaf:visible');
	await expect(visible).toHaveCount(2);
	await expect(visible.first().getByAltText('On the right')).toBeVisible();
	const bounds = (await visible.first().boundingBox())!;
	expect(bounds.width / bounds.height).toBeCloseTo(0.75, 1);
	await reader.press('End');
	await expect(visible).toHaveCount(1);
});

test.describe('narrow zine', () => {
	test.use({
		hasTouch: true,
		viewport: { width: 320, height: 740 },
		colorScheme: 'dark',
		reducedMotion: 'reduce'
	});
	test('drag a thumbnail with touch and read each interior page separately', async ({ page }) => {
		const b = (name: string) => button(page, name);
		await b('Page 2').tap();
		await expect(page.locator('.studio .stage')).toHaveCount(1);
		await b('Text').tap();
		await page.getByLabel('Layer text').fill('Interior');
		await b('Page 2').scrollIntoViewIfNeeded();
		const client = await page.context().newCDPSession(page);
		const thumb = (await b('Page 2').boundingBox())!;
		const y = thumb.y + thumb.height / 3;
		for (const dx of [0, -15, -30, -44, -58]) {
			await client.send('Input.dispatchTouchEvent', {
				type: dx === 0 ? 'touchStart' : 'touchMove',
				touchPoints: [{ x: thumb.x + thumb.width / 2 + dx, y }]
			});
		}
		await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect(b('Cover')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByLabel('Layer text')).toHaveValue('Interior');
		await b('Preview').tap();
		const reader = page.getByRole('region', { name: 'Zine' });
		await expect(reader.getByText('Interior')).toBeVisible();
		await reader.getByRole('button', { name: 'Next page' }).tap();
		await expect(reader.locator('.leaf:visible')).toHaveCount(1);
		await expect(reader.getByText('2 / 4')).toBeVisible();
		await reader.getByRole('button', { name: 'Next page' }).tap();
		await expect(reader.getByText('3 / 4')).toBeVisible();
	});
});
