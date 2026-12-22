import { expect, test } from '@playwright/test';
import { start } from './fixtures/start.ts';
import { presentation } from './fixtures/gallery.ts';

for (const width of [1360, 390])
	test.describe(`Gallery at ${width}`, () => {
		test.use({
			viewport: { width, height: 844 },
			hasTouch: width === 390,
			isMobile: width === 390,
			reducedMotion: 'reduce'
		});
		test('one Gallery, mixed Tiles, Carousel, Undo and draft restore', async ({
			page,
			baseURL
		}) => {
			const shot = async (name: string) => {
				if (process.env.GALLERY_SHOTS)
					await page.screenshot({
						path: `${process.env.GALLERY_SHOTS}/${width}-${name}.png`,
						animations: 'disabled'
					});
			};
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			await page.route('**/*', (r) =>
				new URL(r.request().url()).origin === new URL(baseURL!).origin &&
				r.request().method() === 'GET'
					? r.continue()
					: r.abort()
			);
			await page.goto('/edit/try');
			await start(page);
			await page.locator('[data-plus]').click();
			await expect(page.locator('[data-tile=gallery]')).toBeVisible();
			await shot('content');
			await page.getByRole('tab', { name: 'Layouts' }).click();
			await expect(page.locator('[data-group=Arrangements] [data-tile]')).toHaveText([
				'Grid',
				'List',
				'Gallery',
				'Split'
			]);
			await expect(page.locator('[data-group=Sections] [data-tile] > span:last-child')).toHaveText([
				'Hero',
				'Quote',
				'Accordion',
				...((await page.locator('[data-tile=layout-projects]').count()) ? ['Projects'] : []),
				'Marquee',
				'Divider'
			]);
			await shot('layouts');
			const input = page.getByLabel('Search, or paste a link');
			for (const query of ['Filmstrip', 'Carousel']) {
				await input.fill(query);
				await expect(page.locator('[data-choice=layout-gallery]')).toBeVisible();
			}
			await input.press('Enter');
			const section = page.locator('[data-section]').first();
			await section
				.getByLabel('Upload images')
				.setInputFiles(['static/home/corgi.webp', 'static/home/lisbon.webp']);
			await expect(section.locator('img[data-photo]')).toHaveCount(2);
			await button('Edit gallery').click();
			await expect(presentation(page, 'Masonry')).toBeEnabled();
			await shot('photo-options');
			await page.keyboard.press('Escape');
			await section.getByRole('button', { name: 'Add content' }).click();
			await button('Clock').click();
			await expect(section.locator('[data-node]')).toHaveCount(3);
			await shot('mixed');
			await expect(section.locator('[data-node]').last()).toHaveAttribute('aria-pressed', 'true');
			await section
				.locator('[data-node]')
				.last()
				.getByRole('button', { name: 'Settings', exact: true })
				.click();
			await button('Delete Clock').click();
			await expect(section.locator('[data-node]')).toHaveCount(2);
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(section.locator('[data-node]')).toHaveCount(3);
			await button('Edit gallery').click();
			await expect(presentation(page, 'Masonry')).toBeDisabled();
			await expect(presentation(page, 'Tiles')).toBeChecked();
			await presentation(page, 'Carousel').click();
			await expect(presentation(page, 'Carousel')).toBeChecked();
			await shot('carousel-options');
			await page.keyboard.press('Escape');
			const rail = section.locator('[data-layout=carousel] [data-node]');
			await expect(rail).toHaveCount(3);
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(section.locator('[data-layout=Grid] [data-node]')).toHaveCount(3);
			await button('Redo').click();
			await expect(rail).toHaveCount(3);
			await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
			await page.reload();
			await expect(rail).toHaveCount(3);
			await shot('restored-carousel');
			await button('Edit carousel').click();
			await presentation(page, 'Tiles').click();
			await page.keyboard.press('Escape');
			await button('Preview').click();
			await expect(page.locator('[data-preview] [data-media-id]')).toHaveCount(3);
			await expect(page.locator('[data-preview] img[data-photo]')).toHaveCount(2);
			await shot('mixed-preview');
		});
	});
