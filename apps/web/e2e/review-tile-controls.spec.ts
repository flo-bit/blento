import { expect, test, type Locator } from '@playwright/test';
import { start } from './fixtures/start.ts';

for (const width of [1360, 390])
	test.describe(`Tile actions at ${width}`, () => {
		const phone = width === 390;
		test.use({
			viewport: { width, height: 900 },
			hasTouch: phone,
			isMobile: phone,
			reducedMotion: 'reduce'
		});
		test('converted Links keep their targets, crop and responsive preview beside a labeled Clock', async ({
			page,
			baseURL
		}) => {
			await page.route('**/*', (r) =>
				new URL(r.request().url()).origin === new URL(baseURL!).origin &&
				r.request().method() === 'GET'
					? r.continue()
					: r.abort()
			);
			await page.goto('/edit/try');
			await start(page, 'Grid');
			page.setDefaultTimeout(7500);
			const shot = async (name: string) => {
				if (process.env.GALLERY_SHOTS)
					await page.screenshot({
						path: `${process.env.GALLERY_SHOTS}/${width}-${name}.png`,
						animations: 'disabled'
					});
			};
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			const hit = async (target: Locator) => {
				await target.scrollIntoViewIfNeeded();
				await expect
					.poll(() =>
						target.evaluate((el) => {
							const r = el.getBoundingClientRect();
							return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
						})
					)
					.toBe(true);
				if (phone) await target.tap();
				else await target.click();
			};
			const cards = page.locator('[data-section] [data-node]');
			const bg = cards.first(),
				link = cards.nth(1),
				clock = cards.nth(2);
			const dialog = page.getByRole('dialog');
			for (const [i, title] of ['Hero link', 'Studio'].entries()) {
				await page.locator('[data-plus]').click();
				await page.locator('[data-tile=link]').click();
				await dialog.locator('input').first().fill(`https://example.org/${i}`);
				await dialog.locator('input').nth(1).fill(title);
				await button('Add link').click();
				await cards.nth(i).locator('[data-settings-button]').click();
				const picker = page.waitForEvent('filechooser');
				await button('Add preview image').click();
				await (await picker).setFiles(i ? 'static/home/corgi.webp' : 'static/home/lisbon.webp');
				await expect(button('Replace preview image')).toBeVisible();
				if (!i) await dialog.getByLabel('Fill the card with the preview image').click();
				await page.keyboard.press('Escape');
			}
			await page.locator('[data-plus]').click();
			await button('Clock').click();
			await button('Edit grid').click();
			await page
				.getByRole('group', { name: 'Layout', exact: true })
				.getByRole('radio', { name: 'Gallery' })
				.click();
			await page.keyboard.press('Escape');
			await expect(cards).toHaveCount(3);
			await clock.click({ position: { x: 6, y: 6 } });
			await expect(page.getByRole('dialog', { name: 'Change timezone' })).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(dialog).toHaveCount(0);
			await hit(clock.getByRole('button', { name: 'Add label' }));
			const label = clock.getByRole('textbox', { name: 'Label' });
			await label.fill('Home time');
			await label.press('Enter');
			await hit(clock.getByRole('button', { name: 'Edit label: Home time' }));
			await label.press('Enter');
			expect(
				await clock.evaluate(
					(el) =>
						el.querySelector('.grip')!.getBoundingClientRect().top - el.getBoundingClientRect().top
				)
			).toBeGreaterThan(50);
			await shot('clock-label');
			await link.click({ position: { x: 5, y: 5 } });
			const file = page.waitForEvent('filechooser');
			await hit(link.getByRole('button', { name: 'Change link icon' }));
			await (await file).setFiles('static/home/up.webp');
			await expect(link.locator('.link-icon img')).toBeVisible();
			await shot('link-icon');
			await hit(bg.locator('.link-title'));
			await bg.getByRole('textbox', { name: 'Title' }).press('Enter');
			await expect(bg.locator('[data-remove]')).toHaveCount(0);
			await expect(dialog).toHaveCount(0);
			await hit(bg.locator('[data-settings-button]'));
			await expect(dialog.getByLabel('Fill the card with the preview image')).toBeChecked();
			await page.keyboard.press('Escape');
			await shot('background-link');
			await hit(bg.locator('.crop-toggle'));
			await expect(button('Reposition image')).toBeVisible();
			await button('Done').click();
			const image = bg.locator('.with-background > img');
			const before = await image.getAttribute('src');
			await bg.evaluate(async (el) => {
				const r = el.getBoundingClientRect(),
					data = new DataTransfer();
				const blob = await (await fetch('/home/corgi.webp')).blob();
				data.items.add(new File([blob], 'corgi.webp', { type: 'image/webp' }));
				const clientX = r.left + r.width * 0.6,
					clientY = r.top + r.height * 0.22;
				for (const type of ['dragenter', 'dragover', 'drop'])
					document.elementFromPoint(clientX, clientY)!.dispatchEvent(
						new DragEvent(type, {
							bubbles: true,
							cancelable: true,
							clientX,
							clientY,
							dataTransfer: data
						})
					);
			});
			await expect(image).not.toHaveAttribute('src', before!);
			await expect(cards).toHaveCount(3);
			await expect(bg.locator('.link-title')).toHaveText('Hero link');
			for (const shape of ['Landscape', 'Square']) {
				await button('Edit gallery').click();
				await page
					.getByRole('combobox', { name: 'Max columns' })
					.selectOption(shape === 'Landscape' ? '3' : phone ? '1' : '2');
				await page.getByRole('combobox', { name: 'Frame' }).selectOption(shape);
				await page.keyboard.press('Escape');
				for (const mode of ['editor', 'preview']) {
					if (mode === 'preview') await button('Preview').click();
					const preview = page.locator('[data-media-id] .link-image');
					await expect(preview).toHaveCount(1);
					if (shape === 'Landscape') await expect(preview).toBeHidden();
					else await expect(preview).toBeVisible();
					const size = await preview.evaluate((el) => {
						const tile = el.closest('[data-media-id]')!,
							css = getComputedStyle(tile);
						return {
							names: css.containerName.split(' '),
							type: css.containerType,
							width: tile.clientWidth,
							height: tile.clientHeight
						};
					});
					expect(size.names).toContain('card');
					expect(size.type).toBe('size');
					expect(size.width > 304).toBe(shape === 'Square');
					expect(size.height > 288).toBe(shape === 'Square');
					await shot(`${shape}-${mode}`);
				}
				await button('Edit').click();
			}
		});
	});
