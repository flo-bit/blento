import { chromium, expect } from '@playwright/test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { origin } from './options.mjs';

const out = await mkdtemp(join(tmpdir(), 'publish-stories-'));
console.log(out);
const browser = await chromium.launch();
const examples = [
	['gallery', 'light', 1280],
	['carousel', 'dark', 390],
	['links&theme=Swiss&colors=Marble', 'light', 390],
	['gallery&theme=Blueprint&colors=Diazo', 'dark', 1280],
	['gallery&theme=Scrapbook', 'light', 390, 'custom'],
	['links&theme=Terminal', 'dark', 390, 'long'],
	['grid', 'light', 1280],
	['grid', 'light', 390],
	['grid&theme=Blueprint&colors=Diazo', 'dark', 1280, 'edited'],
	['grid&theme=Blueprint&colors=Diazo', 'dark', 390, 'edited'],
	['grid', 'light', 390, 'custom'],
	['grid', 'light', 1280, 'long'],
	['grid', 'light', 390, 'mixed'],
	['grid&theme=Blueprint&colors=Diazo', 'light', 1280],
	['grid&theme=Blueprint&colors=Diazo', 'dark', 390],
	['grid&theme=Candy&colors=Bonbon', 'light', 1280],
	['grid&theme=Candy&colors=Bonbon', 'light', 390]
];

// Change only the starter written by this test's fresh homepage. Neither the fixture
// build nor the app has a switch, alternate layout or source rewrite for these cases.
function changeStarter(variant) {
	const put = IDBObjectStore.prototype.put;
	IDBObjectStore.prototype.put = function (value, key) {
		if (this.name === 'local' && key === 'draft') {
			const { children } = value.doc.pages[0].value.sections.find((s) => s.preset === 'grid');
			const city = children.find((node) => node.id === 'preview-city');
			if (!city || children.length !== 6) throw Error('Expected the Osaka starter');
			if (variant === 'edited') {
				for (const { placement } of children) {
					const { wide, default: phone } = placement;
					wide.x = (wide.x + 4) % 8;
					phone.y = phone.y < 7 ? phone.y + 6 : phone.y < 13 ? phone.y - 7 : phone.y + 2;
				}
				city.style.imageFrame = { ratio: 'original', x: 900, y: 180, zoom: 145 };
				children.push({
					id: 'preview-note',
					kind: 'leaf',
					content: {
						$type: 'page.atmo.content#text',
						format: 'markdown',
						text: 'Notes from the night train'
					},
					style: { surface: 'accent', look: 'display', align: 'center', verticalAlign: 'center' },
					placement: {
						$type: 'page.atmo.placement#gridCell',
						default: { x: 0, y: 13, width: 8, height: 2 },
						wide: { x: 0, y: 6, width: 8, height: 2 }
					}
				});
			} else {
				const extra = [
					{ $type: 'page.atmo.content#link', uri: 'https://github.com/mina' },
					{ $type: 'page.atmo.content#link', uri: 'https://bsky.app/profile/mina.example' },
					{
						$type: 'page.atmo.content#link',
						uri: 'https://www.example.com/posts',
						title: 'Notebook'
					},
					{
						$type: 'page.atmo.content#embed',
						provider: 'spotify',
						uri: 'https://open.spotify.com/playlist/OfflineExample'
					}
				];
				extra.forEach((content, i) =>
					children.push({
						id: `extra-${i}`,
						kind: 'leaf',
						content,
						...(i < 2 && { presentation: { $type: 'page.atmo.presentation#icon' } }),
						placement: {
							$type: 'page.atmo.placement#gridCell',
							default: { x: i * 2, y: 17, width: 2, height: 2 },
							wide: { x: i * 2, y: 6, width: 2, height: 2 }
						}
					})
				);
			}
		}
		return put.call(this, value, key);
	};
}

// Sample the starter map away from labels and the pin. Its saturated orange
// roads are absent from both the symbolic fallback and the page background.
async function checkWatercolor(bytes, left, top) {
	const rgb = await sharp(bytes)
		.extract({ left, top, width: 100, height: 100 })
		.removeAlpha()
		.raw()
		.toBuffer();
	let roads = 0;
	for (let i = 0; i < rgb.length; i += 3)
		if (rgb[i] > 220 && rgb[i + 1] > 115 && rgb[i + 1] < 180 && rgb[i + 2] < 112) roads++;
	expect(roads).toBeGreaterThan(100);
}

// The public and editor addresses may differ. Compare the composition above the address.
const composition = (png) =>
	sharp(png).extract({ left: 0, top: 0, width: 1080, height: 1300 }).raw().toBuffer();
try {
	for (const [index, [choice, colorScheme, width, variant]] of examples.entries()) {
		const label = `${index}-${choice.split('&')[0]}-${colorScheme}-${width}`;
		const context = await browser.newContext({
			viewport: { width, height: 844 },
			colorScheme,
			isMobile: width === 390,
			hasTouch: width === 390,
			reducedMotion: 'reduce',
			serviceWorkers: 'block'
		});
		const problems = [];
		context.on('page', (p) => {
			p.on('pageerror', (e) => {
				console.error(e.message);
				problems.push(e.message);
			});
			p.on('console', (m) => {
				if (m.type() === 'error' && !m.text().includes('AJAXError: Offline publishing sandbox')) {
					console.error(m.text());
					problems.push(m.text());
				}
			});
		});
		await context.routeWebSocket(/.*/, (ws) => {
			problems.push(ws.url());
			ws.close();
		});
		await context.route(/^https?:/, (route) => {
			const req = route.request();
			const url = new URL(req.url());
			if (
				req.method() !== 'GET' ||
				url.origin !== origin ||
				!/^\/(?:$|assets\/|home\/|atmo\/|edit\/try$|mina\.example\/edit$|did:example:mina\/edit$|p\/mina\.example$)/.test(
					url.pathname
				)
			) {
				problems.push(req.url());
				return route.abort();
			}
			return route.continue();
		});
		const page = await context.newPage();
		page.setDefaultTimeout(12000);
		const button = (name, p = page) => p.getByRole('button', { name, exact: true });
		const shot = async (name, p = page) => {
			await p.evaluate(() => document.fonts.ready);
			await p.screenshot({
				path: join(out, `${label}-${name}.png`),
				animations: 'disabled',
				fullPage: name === 'page'
			});
		};
		const download = async (name, p = page) => {
			// The export itself allows six seconds for images, plus font loading and encoding.
			await expect(p.getByAltText('Story preview')).toBeVisible({ timeout: 12000 });
			const pending = p.waitForEvent('download');
			await p.getByRole('link', { name: 'Download story image' }).click();
			const file = await pending;
			const bytes = await readFile(await file.path());
			expect(bytes.toString('ascii', 1, 4)).toBe('PNG');
			expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1080, 1920]);
			await file.saveAs(join(out, `${label}-${name}.png`));
			return bytes;
		};
		try {
			const grid = choice.startsWith('grid');
			if (variant === 'edited') await page.emulateMedia({ colorScheme: 'light' });
			await page.goto(origin + '/?layout=' + choice);
			const checkMap = async (p) => {
				const map = p.locator('img[data-map-snapshot]');
				await expect(map).toHaveJSProperty('naturalWidth', 1152);
				await expect(p.locator('.maplibregl-canvas')).toHaveCount(0);
			};
			if (grid) await checkMap(page);
			if (variant === 'edited' || variant === 'mixed') await page.evaluate(changeStarter, variant);
			await page
				.getByRole('button', { name: /Start editing:/ })
				.first()
				.click();
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			if (grid) await checkMap(page);
			if (variant === 'edited') {
				await button('Design').click();
				const picker = page.getByRole('dialog', { name: 'Design' });
				const dark = button('Use dark colors');
				if (!(await dark.isVisible())) await button('Use light colors').click();
				await dark.click();
				await picker.getByRole('button', { name: /^Customize/ }).click();
				await picker.getByRole('combobox', { name: 'Corners', exact: true }).selectOption('lg');
				await button('Done').click();
				await page.emulateMedia({ colorScheme });
				await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			}
			if (variant === 'long') {
				await button('Site settings').click();
				await page
					.getByRole('dialog')
					.getByLabel('Site name', { exact: true })
					.fill('Mina’s extraordinary unbrokenword'.repeat(3));
				await button('Close dialog').click();
				await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			}
			await button('Publish').click();
			await button('Continue as @mina.example').click();
			const ready = page.getByRole('dialog', { name: 'Ready to publish?' });
			await expect(ready).toBeVisible();
			await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
			await expect(ready.getByAltText('Link preview')).toHaveJSProperty('naturalWidth', 1200, {
				timeout: 10000
			});
			await expect(ready.getByAltText('Link preview')).toHaveJSProperty('naturalHeight', 630);
			const src = await ready.getByAltText('Link preview').getAttribute('src');
			expect(src).toMatch(/^data:image\/jpeg;base64,/);
			const og = Buffer.from(src.split(',')[1], 'base64');
			await writeFile(join(out, label + '-og.jpg'), og);
			if (grid && !variant) await checkWatercolor(og, 838, 116);
			await shot('first');
			if (width === 1280 && colorScheme === 'light' && !variant) {
				await page.emulateMedia({ colorScheme: 'dark' });
				await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
				await shot('switched');
				await page.emulateMedia({ colorScheme });
			}
			if (variant === 'custom') {
				await button('Site icon and link preview').click();
				const pending = page.waitForEvent('filechooser');
				await button('Choose Link preview').click();
				await (
					await pending
				).setFiles(fileURLToPath(new URL('../../static/home/preview/fuji.webp', import.meta.url)));
				await expect(button('Reset Link preview')).toBeVisible();
				await expect(ready.getByAltText('Link preview')).toHaveAttribute('src', /^blob:/);
				await shot('custom');
				await button('Reset Link preview').click();
				await expect(ready.getByAltText('Link preview')).toHaveJSProperty('naturalWidth', 1200);
				const second = page.waitForEvent('filechooser');
				await button('Choose Link preview').click();
				await (
					await second
				).setFiles(fileURLToPath(new URL('../../static/home/preview/fuji.webp', import.meta.url)));
				await expect(button('Reset Link preview')).toBeVisible();
			}
			await button('Publish', ready).click();
			await expect(page.getByRole('dialog', { name: 'Your site is live!' })).toBeVisible();
			const first = await download('story');
			if (grid && !variant) await checkWatercolor(first, 172, 1110);
			await shot('success');
			const [live] = await Promise.all([
				context.waitForEvent('page'),
				page.getByRole('link', { name: 'View website' }).click()
			]);
			await expect(live.locator('[data-atmo-site=stored]')).toBeVisible();
			if (grid) {
				await expect(live.locator('.grid-card')).toHaveCount(
					variant === 'edited' ? 7 : variant === 'mixed' ? 10 : 6
				);
				await checkMap(live);
				if (choice.includes('theme=Blueprint') && !variant) {
					await expect(live.locator('.grid-card .card').first()).toHaveCSS('border-radius', '0px');
					await expect(live.locator('.grid-card [data-action=filled]')).toHaveCSS(
						'border-radius',
						'0px'
					);
				}
				const drawing = live.locator('.grid-card img.object-contain[src^="blob:"]').first();
				await expect.poll(() => drawing.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
				if (variant === 'edited')
					await expect(live.getByText('Notes from the night train')).toBeVisible();
			}
			await shot('page', live);
			const sandbox = await live.locator('.sandbox').boundingBox();
			const share = button('Share', live);
			expect(sandbox.x + sandbox.width).toBeLessThan((await share.boundingBox()).x);
			await share.click();
			const published = await download('public', live);
			if (grid) expect((await composition(published)).equals(await composition(first))).toBe(true);
			await shot('public-share', live);
			await live.close();
			await page.bringToFront();
			await page.keyboard.press('Escape');
			await button('Site settings').click();
			await page
				.getByRole('dialog')
				.getByLabel('Site name', { exact: true })
				.fill('PRIVATE DRAFT, NEVER SHARE THIS');
			await page
				.getByRole('dialog', { name: 'Site settings' })
				.getByRole('button', { name: 'Close dialog', exact: true })
				.click();
			await button('Account menu').click();
			await page.getByRole('menuitem', { name: 'Share website' }).click();
			const next = await download('account');
			expect(next.equals(first)).toBe(true);
			await shot('account-dialog');
			if (width === 1280 && colorScheme === 'light' && !variant) {
				await button('Close dialog').click();
				await page.evaluate(() => {
					window.createImageBitmap = async () => {
						throw Error('Missing media');
					};
					document.fonts.load = async () => {
						throw Error('Missing fonts');
					};
				});
				await button('Account menu').click();
				await page.getByRole('menuitem', { name: 'Share website' }).click();
				const fallback = await download('no-images');
				expect(fallback.equals(first)).toBe(false);
			}
			expect(problems).toEqual([]);
			console.log('verified', label);
		} catch (e) {
			await shot('error');
			console.error(problems);
			throw e;
		} finally {
			await context.close();
		}
	}
} finally {
	await browser.close();
}
