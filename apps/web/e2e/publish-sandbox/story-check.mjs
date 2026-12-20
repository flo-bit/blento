import { chromium, expect } from '@playwright/test';
import { mkdtemp, readFile } from 'node:fs/promises';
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
	['gallery&theme=Scrapbook', 'light', 390],
	['links&theme=Terminal', 'dark', 390]
];
try {
	for (const [index, [choice, colorScheme, width]] of examples.entries()) {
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
			await p.screenshot({ path: join(out, `${label}-${name}.png`), animations: 'disabled' });
		};
		const download = async (name, p = page) => {
			await expect(p.getByAltText('Story preview')).toBeVisible();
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
			await page.goto(origin + '/?layout=' + choice);
			await page
				.getByRole('button', { name: /Start editing:/ })
				.first()
				.click();
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			if (index === 5) {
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
			await shot('first');
			if (index === 0) {
				await page.emulateMedia({ colorScheme: 'dark' });
				await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
				await shot('switched');
				await page.emulateMedia({ colorScheme });
			}
			if (index === 4) {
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
			await shot('success');
			const [live] = await Promise.all([
				context.waitForEvent('page'),
				page.getByRole('link', { name: 'View website' }).click()
			]);
			await expect(live.locator('[data-atmo-site=stored]')).toBeVisible();
			await shot('page', live);
			await button('Share', live).click();
			await download('public', live);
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
			if (index === 0) {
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
