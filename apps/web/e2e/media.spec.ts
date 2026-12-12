import { test, expect, type Page } from '@playwright/test';

const photos = ['static/home/corgi.webp', 'static/home/up.webp', 'static/home/abbey-road.webp'];
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(150_000);
	const origin = new URL(baseURL!).origin;
	await page.route(
		(url) => url.origin !== origin && /^https?:/.test(url.protocol),
		(route) => route.abort()
	);
	page.on('request', (request) => {
		if (request.method() === 'POST' && !request.url().endsWith('/api/csp-report'))
			throw new Error(`Unexpected request: ${request.url()}`);
	});
	await page.goto('/edit/try');
	await expect(button(page, 'Start editing')).toBeVisible({ timeout: 60_000 });
	await button(page, 'Start editing').click();
	await button(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await button(page, 'Structure').click();
});
async function add(page: Page, name: string) {
	await button(page, 'Add').click();
	await button(page, 'Sections').click();
	const search = page.getByRole('searchbox', { name: 'Search sections' });
	await search.fill(name);
	await page.locator('[data-tile]').getByText(name, { exact: true }).first().click();
}

test('Gallery keeps batched uploads, order and captions through history and Preview', async ({
	page
}) => {
	await add(page, 'Gallery');
	const group = page.getByRole('group', { name: 'gallery editor' });
	const picker = page.waitForEvent('filechooser');
	await group.getByRole('button', { name: /drop photos|Add photos/ }).click();
	await (await picker).setFiles(photos);
	const images = group.locator('img[data-photo]');
	await expect(images).toHaveCount(3);
	await button(page, 'Undo').click();
	await expect(images).toHaveCount(0);
	await button(page, 'Redo').click();
	await expect(images).toHaveCount(3);
	await images.first().click();
	await button(page, 'Add caption').click();
	const caption = page.getByRole('textbox', { name: 'Caption' });
	await caption.fill('On the trail');
	await caption.press('Enter');
	await button(page, 'Move later').click();
	await expect(group.locator('[data-node]').nth(1)).toContainText('On the trail');
	await group.locator('[aria-pressed=true] .grip').dragTo(images.first());
	await expect(group.locator('[data-node]').first()).toContainText('On the trail');
	await group.locator('[data-node]').first().press('ArrowRight');
	await expect(group.locator('[data-node]').nth(1)).toContainText('On the trail');
	await group.locator('[data-settings-button]').click();
	await page.getByLabel('Alt text', { exact: true }).fill('Corgi');
	const url = page.getByRole('textbox', { name: 'URL', exact: true });
	await url.fill('https://example.org/trail');
	await url.press('Enter');
	await page.keyboard.press('Escape');
	await expect(images.nth(1)).toHaveAttribute('alt', 'Corgi');
	await expect(group.locator('a')).toHaveCount(0);
	await button(page, 'Preview').click();
	await button(page, 'View image fullscreen: Corgi').click();
	const lightbox = page.getByRole('dialog', { name: 'Gallery' });
	await expect(lightbox).toContainText('2 / 3');
	await expect(lightbox).toContainText('On the trail');
	await expect(lightbox.getByRole('link')).toHaveAttribute('href', 'https://example.org/trail');
	await page.keyboard.press('ArrowRight');
	await expect(lightbox).toContainText('3 / 3');
	await button(page, 'Next photo').click();
	await expect(lightbox).toContainText('1 / 3');
	const stage = lightbox.getByRole('group', { name: 'Photo' });
	const box = await stage.boundingBox();
	await page.mouse.move(box!.x + 180, box!.y + 120);
	await page.mouse.down();
	await page.mouse.move(box!.x + 70, box!.y + 120);
	await page.mouse.up();
	await expect(lightbox).toContainText('2 / 3');
	await page.keyboard.press('Escape');
	await expect(lightbox).toHaveCount(0);
	await expect(button(page, 'Edit')).toBeVisible();
});

test('Gallery accepts drops and adapts every layout without changing the album', async ({
	page
}, testInfo) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await add(page, 'Gallery');
	const group = page.getByRole('group', { name: 'gallery editor' });
	await group.getByLabel('Upload images').setInputFiles(photos);
	await group.evaluate((el) => {
		const files = el.querySelector<HTMLInputElement>('input[multiple]')!.files!;
		const dataTransfer = new DataTransfer();
		for (const file of files) dataTransfer.items.add(file);
		el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
	});
	await expect(group.locator('img[data-photo]')).toHaveCount(6);
	await button(page, 'Gallery, section settings').click();
	const layout = page.getByRole('combobox', { name: 'Layout', exact: true });
	for (const value of ['Masonry', 'Justified', 'Filmstrip', 'Slideshow']) {
		await layout.selectOption(value);
		const track = group.locator(`[data-layout=${value}]`);
		await expect(track).toBeVisible();
		await expect(track.locator('img[data-photo]')).toHaveCount(6);
		await expect
			.poll(() =>
				track
					.locator('[data-media-id]')
					.evaluateAll((tiles) =>
						tiles.every((tile) => tile.clientWidth > 0 && tile.clientHeight > 0)
					)
			)
			.toBe(true);
		if (value === 'Justified') {
			await page.keyboard.press('Escape');
			await expect(layout).toBeHidden();
			await group.screenshot({ path: testInfo.outputPath('justified.png') });
			await button(page, 'Gallery, section settings').click();
		}
	}
	await page.keyboard.press('Escape');
	await button(page, 'Preview').click();
	await page.setViewportSize({ width: 320, height: 680 });
	const slide = page.locator('[data-layout=Slideshow]');
	await expect(slide).toBeVisible();
	await button(page, 'Next slide').click();
	await expect
		.poll(() => slide.evaluate((el) => Math.abs(el.scrollLeft - el.clientWidth)))
		.toBeLessThan(2);
	await page.screenshot({ path: testInfo.outputPath('phone.png') });
});

test('Carousel scrolls between real cards and uses the narrow viewport', async ({ page }) => {
	await add(page, 'Carousel');
	const group = page.getByRole('group', { name: 'carousel editor' });
	await group.getByLabel('Upload images').setInputFiles(photos);
	await expect(group.locator('[data-node]')).toHaveCount(3);
	await button(page, 'Preview').click();
	await page.setViewportSize({ width: 360, height: 720 });
	const rail = page.locator('[data-layout=carousel]');
	await expect(rail.locator('img')).toHaveCount(3);
	await button(page, 'Next slide').click();
	await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50);
	await expect(button(page, 'Previous slide')).toBeEnabled();
});

test('Marquee edits text in place, pauses and respects reduced motion', async ({ page }) => {
	await add(page, 'Marquee');
	const group = page.getByRole('group', { name: 'marquee editor' });
	await group.getByRole('button', { name: 'Text', exact: true }).click();
	const text = group.getByRole('textbox', { name: 'Text' });
	await text.fill('Next stop: London');
	await text.press('Enter');
	await button(page, 'Preview').click();
	await expect(page.getByText('Next stop: London').first()).toBeVisible();
	const belt = page.locator('.marquee .belt');
	await button(page, 'Pause marquee').click();
	await expect(belt).toHaveCSS('animation-play-state', 'paused');
	await button(page, 'Play marquee').click();
	await expect(belt).toHaveCSS('animation-play-state', 'running');
	await expect.poll(() => page.getByText('Next stop: London').count()).toBeGreaterThan(1);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(page.getByText('Next stop: London')).toHaveCount(1);
	await expect(button(page, 'Pause marquee')).toHaveCount(0);
});
