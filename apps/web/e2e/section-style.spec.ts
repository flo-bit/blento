import { expect, test } from '@playwright/test';

for (const width of [1280, 320])
	test.describe(`section paper at ${width}px`, () => {
		const phone = width === 320;
		test.use({
			viewport: { width, height: phone ? 740 : 880 },
			hasTouch: phone,
			colorScheme: phone ? 'dark' : 'light'
		});
		test('paints the canvas, preserves legacy rhythm and previews safe, reversible gaps', async ({
			page,
			baseURL
		}, info) => {
			test.setTimeout(120000);
			const origin = new URL(baseURL!).origin;
			const writes: string[] = [];
			await page.route('**/*', (route) => {
				const request = route.request();
				const url = new URL(request.url());
				if (request.method() !== 'GET') {
					if (url.pathname !== '/api/csp-report') writes.push(url.pathname);
					return route.abort();
				}
				if (url.origin !== origin) return route.abort();
				if (url.pathname === '/api/stickers') return route.fulfill({ json: { items: [] } });
				return route.continue();
			});
			const b = (name: string) => page.getByRole('button', { name, exact: true });
			const sheet = page.getByRole('dialog');
			const radio = (name: string) => sheet.getByRole('radio', { name, exact: true });
			const select = (name: string) => sheet.getByRole('combobox', { name, exact: true });
			const shot = async (name: string) => {
				await page.evaluate(() => document.fonts.ready);
				await page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' });
			};
			const hero = page.locator('[data-story=hero]');
			const split = page.locator('[data-story=split]');
			const frame = page.locator('.section-frame').filter({ has: split });
			const esc = async () => {
				await page.keyboard.press('Escape');
				await expect(sheet).toHaveCount(0);
			};
			await page.routeWebSocket('**/*', (socket) => socket.close());
			const code = Buffer.from(
				JSON.stringify({
					version: 1,
					parts: [
						{ kind: 'hero', frame: { width: 'full', space: 'flush' }, options: { height: 'tall' } },
						{
							kind: 'split',
							options: { tone: 'accent' },
							frame: {
								...(phone ? { surface: 'dusk' } : {}),
								space: 'airy',
								bodyLeading: 'airy',
								headingTracking: 'open',
								textMeasure: 'narrow'
							}
						}
					]
				})
			).toString('base64url');
			await page.goto(`/edit/try#layout=${code}`);
			await b('Use this layout').click({ timeout: 30000 });
			await hero.getByRole('textbox', { name: 'Hero title' }).fill('Orbital Almanac');
			await hero
				.getByRole('textbox', { name: 'Description' })
				.fill('A field guide to the night sky.');
			await split.getByRole('textbox', { name: 'Split title' }).fill('After sunset');
			await split
				.getByRole('textbox', { name: 'Description' })
				.fill(
					'Meet us at the old observatory for an evening of slow looking. Bring a blanket and a notebook.'
				);
			await b('Style Hero background').click();
			await radio('Dusk').click();
			await radio('Dots').click();
			await esc();
			await expect(hero.locator('.hero')).toHaveCSS('color', 'rgb(255, 255, 255)');
			await expect(hero.locator('.hero')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
			await expect(split.locator('.split')).toHaveClass(/accent/);
			await b('Style Split background').click();
			await expect(radio('Accent')).toBeChecked();
			await expect(sheet.locator('[data-paper-sample]')).toHaveCount(8);
			await expect(b('Add background photo')).toBeVisible();
			await radio('Glow').click();
			await expect(split.locator('.split')).toHaveClass(/clear/);
			await expect(frame).toHaveAttribute('data-surface', 'glow');
			await esc();
			await b('Undo').click();
			await expect(split.locator('.split')).toHaveClass(/accent/);
			if (phone) {
				await expect(frame).toHaveAttribute('data-surface', 'dusk');
				await b('Style Split background').tap();
				await b('Remove inset color').tap();
				await expect(radio('Dusk')).toBeChecked();
				await expect(split.locator('.split')).toHaveClass(/clear/);
				await radio('Glow').tap();
				await esc();
			} else {
				await expect(frame).not.toHaveAttribute('data-surface');
				await b('Redo').click();
			}
			await b('Style Split background').click();
			await radio('Grid').click();
			await expect(sheet.getByText('Text spacing')).toHaveCount(0);
			await expect(select('Gap above')).toHaveCount(0);
			await shot('paper');
			await esc();
			await expect(frame).toHaveAttribute('data-texture', 'grid');
			const section = frame.locator('section[data-section]');
			const position = { x: 4, y: 48 };
			if (phone) await section.tap({ position });
			else await section.click({ position });
			await expect(sheet).toHaveCount(0);
			if (phone) await b('Style Split background').tap();
			else await section.click({ position, button: 'right' });
			await expect(radio('Glow')).toBeChecked();
			await esc();
			// Gap lives in the section's settings, next to its other layout options.
			const gap = page.getByRole('combobox', { name: 'Gap above', exact: true });
			const settings = b('Split, section settings');
			await settings.evaluate((el) => el.scrollIntoView({ block: 'center' }));
			if (phone) await settings.tap();
			else await settings.click();
			await gap.selectOption('32');
			await expect(frame).toHaveAttribute('data-gap-before', '32');
			await b('Undo').click();
			await expect(frame).not.toHaveAttribute('data-gap-before');
			await expect(frame).toHaveAttribute('data-text-measure', 'narrow');
			await b('Redo').click();
			await expect(frame).toHaveAttribute('data-gap-before', '32');
			await shot('gap');
			await expect(radio('Glow')).toHaveCount(0);
			await gap.selectOption('-16');
			await esc();
			await expect(frame).toHaveAttribute('data-gap-before', '-16');
			// The insert control sits on the seam and takes no room of its own.
			const insert = (await b('New section after Hero').boundingBox())!;
			const above = (await page
				.locator('section[data-section]')
				.filter({ has: hero })
				.boundingBox())!;
			expect(Math.abs(insert.y + insert.height / 2 - (above.y + above.height))).toBeLessThanOrEqual(
				2
			);
			await expect(page.locator('[data-guest-draft="saved"]')).toBeAttached();
			await page.reload();
			await expect(b('Undo')).toBeDisabled({ timeout: 45000 });
			await b('Preview').click();
			await expect(b('New section after Hero')).toHaveCount(0);
			await expect(frame).toHaveAttribute('data-gap-before', '-16');
			await expect(frame).toHaveCSS('background-image', /linear-gradient.*radial-gradient/);
			await expect(split.getByRole('heading', { name: 'After sunset' })).toHaveCSS(
				'letter-spacing',
				/px/
			);
			const leading = await split.locator('p').evaluate((el) => {
				const s = getComputedStyle(el);
				return parseFloat(s.lineHeight) / parseFloat(s.fontSize);
			});
			expect(leading).toBeCloseTo(1.85);
			await expect(hero.locator('p')).not.toHaveCSS('--theme-body-leading', '1.85');
			const first = page.locator('.section-frame').filter({ has: hero });
			const a = (await first.boundingBox())!;
			const next = (await frame.boundingBox())!;
			expect(a.y + a.height - next.y).toBeGreaterThan(0);
			expect(a.y + a.height - next.y).toBeLessThanOrEqual(16);
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				width
			);
			await frame.evaluate((el) =>
				window.scrollBy(
					0,
					el.getBoundingClientRect().top -
						window.innerHeight * (window.innerWidth < 480 ? 0.6 : 0.73)
				)
			);
			await shot('preview');
			if (phone) {
				await b('Edit').click();
				await b('Site settings').click();
				await page.getByText('Fonts & corners', { exact: true }).click();
				await select('Button corners').evaluate((el) => el.scrollIntoView({ block: 'center' }));
				await shot('corners');
				expect((await select('Card corners').boundingBox())!.width).toBeGreaterThan(155);
			}
			expect(writes).toEqual([]);
		});
	});
