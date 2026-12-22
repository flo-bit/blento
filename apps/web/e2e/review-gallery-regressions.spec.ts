import { expect, test, type Page } from '@playwright/test';
import { start } from './fixtures/start.ts';
import { savedSection } from './fixtures/saved-section.ts';
import { presentation } from './fixtures/gallery.ts';

const files = ['static/home/corgi.webp', 'static/home/lisbon.webp'];
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function upload(page: Page) {
	await page.locator('[data-plus]').click();
	await button(page, 'Photos').click();
	const chooser = page.waitForEvent('filechooser');
	await button(page, 'Upload photos').click();
	await (await chooser).setFiles(files);
}
async function reload(page: Page) {
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	await page.reload();
}
for (const width of [1360, 390, 320])
	test.describe(`Gallery regression at ${width}`, () => {
		test.use({
			viewport: { width, height: 844 },
			hasTouch: width < 768,
			isMobile: width < 768,
			reducedMotion: 'reduce'
		});
		const shot = async (page: Page, name: string) => {
			if (process.env.GALLERY_SHOTS)
				await page.screenshot({
					path: `${process.env.GALLERY_SHOTS}/${width}-${name}.png`,
					animations: 'disabled'
				});
		};
		test.beforeEach(async ({ page, baseURL }) => {
			await page.route('**/*', (r) =>
				new URL(r.request().url()).origin === baseURL && r.request().method() === 'GET'
					? r.continue()
					: r.abort()
			);
			await page.goto('/edit/try');
		});
		test('List photo batches stay in order after Undo, reload and Preview', async ({ page }) => {
			await start(page, 'List');
			await upload(page);
			const rows = page.locator('[data-section=links] [data-row]');
			await expect(rows).toHaveCount(2);
			await expect(page.locator('[data-section]')).toHaveCount(1);
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(rows).toHaveCount(0);
			await page.getByTitle('Redo', { exact: true }).click();
			await expect(rows).toHaveCount(2);
			await reload(page);
			await expect(rows).toHaveCount(2);
			await shot(page, 'list');
			await button(page, 'Preview').click();
			const images = page.locator('[data-preview] img[src^="blob:"]');
			await expect(images).toHaveCount(2);
			await expect
				.poll(() =>
					images.evaluateAll((els) => els.map((e) => (e as HTMLImageElement).naturalWidth))
				)
				.toEqual([300, 670]);
			await shot(page, 'list-preview');
		});
		test('Canvas shows separate photo hosts', async ({ page }) => {
			await start(page);
			await savedSection(page, 'canvas');
			await upload(page);
			const hosts = page.locator('[data-canvas-editor] .placement');
			await expect(hosts).toHaveCount(2);
			await reload(page);
			await expect(hosts).toHaveCount(2);
			const a = (await hosts.first().boundingBox())!,
				b = (await hosts.last().boundingBox())!;
			expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
			await shot(page, 'canvas');
			await button(page, 'Preview').click();
			await expect(page.locator('[data-canvas] img')).toHaveCount(2);
			await shot(page, 'canvas-preview');
		});
		test('Drawing stays editable and uncropped in Landscape Tiles', async ({ page }) => {
			await start(page, 'Grid');
			await page.locator('[data-plus]').click();
			await button(page, 'Drawing').click();
			const canvas = page.getByRole('img', { name: 'Drawing canvas' });
			await canvas.click({ position: { x: 24, y: 30 } });
			await button(page, 'Add drawing').click();
			await page.keyboard.press('Escape');
			await button(page, 'Edit grid').click();
			await page
				.getByRole('group', { name: 'Layout', exact: true })
				.getByRole('radio', { name: 'Gallery' })
				.click();
			await page.getByRole('combobox', { name: 'Frame' }).selectOption('Landscape');
			await page.keyboard.press('Escape');
			const tile = page.locator('[data-layout=Grid] [data-node]');
			const image = tile.locator('img');
			await expect(image).toHaveCSS('object-fit', 'contain');
			const before = await image.getAttribute('src');
			await tile.click({ position: { x: 12, y: 12 } });
			await expect(button(page, 'Add caption')).toHaveCount(0);
			await expect(tile.getByRole('button', { name: 'Settings' })).toBeVisible();
			await shot(page, 'draw-edit');
			if (width < 768) await button(page, 'Edit drawing').tap();
			else await button(page, 'Edit drawing').click();
			await canvas.click({ position: { x: 100, y: 105 } });
			await button(page, 'Done').click();
			await expect(image).not.toHaveAttribute('src', before!);
			const after = await image.getAttribute('src');
			await reload(page);
			await expect(image).toHaveAttribute('src', after!);
			await button(page, 'Preview').click();
			const preview = page.locator('[data-preview] [data-media-id] img');
			await expect(preview).toHaveAttribute('src', after!);
			await expect(preview).toHaveCSS('object-fit', 'contain');
			await shot(page, 'draw-preview');
		});
		test('photo captions use the gallery width outside Tiles', async ({ page }) => {
			await start(page);
			await upload(page);
			await upload(page);
			const group = page.getByRole('group', { name: 'gallery editor' });
			await expect(group.locator('[data-node]')).toHaveCount(4);
			await button(page, 'Add caption').click();
			const caption = page.getByRole('textbox', { name: 'Caption' });
			await caption.fill('On the trail');
			await caption.press('Enter');
			await reload(page);
			for (const mode of ['Tiles', 'Masonry', 'Justified', 'Filmstrip', 'Slideshow']) {
				if (mode !== 'Tiles') {
					await button(page, 'Edit gallery').click();
					await presentation(page, mode).click();
					await page.keyboard.press('Escape');
				}
				await button(page, 'Preview').click();
				const label = page.locator('[data-preview] .picture .caption');
				await expect(label).toHaveText('On the trail');
				await expect(label).toHaveCSS(
					'font-size',
					width === 1360 && mode !== 'Tiles' ? '15.2px' : '12px'
				);
				await shot(page, `cap-${mode}`);
				await button(page, 'Edit').click();
			}
		});
	});
