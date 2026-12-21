import { chromium, expect } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { origin, host } from './options.mjs';

const site = `${origin}/p/mina.example`;
const editor = `${origin}/mina.example/edit`;
const out = await mkdtemp(join(tmpdir(), 'publish-sandbox-'));
console.log(out);
const browser = await chromium.launch();
try {
	for (const width of [1280, 390]) {
		const phone = width === 390;
		const context = await browser.newContext({
			viewport: { width, height: 844 },
			colorScheme: phone ? 'dark' : 'light',
			isMobile: phone,
			hasTouch: phone,
			serviceWorkers: 'block',
			reducedMotion: 'reduce'
		});
		/** @type {string[]} */
		const unexpected = [];
		await context.addInitScript(() => {
			const activity = { reads: 0, writes: 0, claims: 0 };
			Object.assign(window, { activity });
			// Record the reveal at its start, even if it finishes before Playwright inspects it.
			const animate = Element.prototype.animate;
			Element.prototype.animate = function (...args) {
				const animation = animate.apply(this, args);
				if (this.tagName === 'H2')
					this.setAttribute('data-reveal', String(this === document.activeElement));
				return animation;
			};
			const get = IDBObjectStore.prototype.get;
			/** @param {Parameters<typeof get>} args */
			IDBObjectStore.prototype.get = function (...args) {
				if (this.name === 'local') activity.reads++;
				return get.apply(this, args);
			};
			const put = IDBObjectStore.prototype.put;
			/** @param {Parameters<typeof put>} args */
			IDBObjectStore.prototype.put = function (...args) {
				if (this.name === 'sites') activity.writes++;
				return put.apply(this, args);
			};
			const set = Storage.prototype.setItem;
			/** @param {string} key @param {string} value */
			Storage.prototype.setItem = function (key, value) {
				if (key.endsWith(':address')) activity.claims++;
				return set.call(this, key, value);
			};
			Object.defineProperty(navigator, 'clipboard', {
				configurable: true,
				value: {
					/** @param {string} text */
					writeText: async (text) => {
						Object.assign(window, { copied: text });
					}
				}
			});
		});
		let gets = 0;
		context.on('page', (tab) => {
			tab.on('pageerror', (e) => {
				console.error(e);
				unexpected.push(e.message);
			});
			tab.on('console', (msg) => {
				// Bento uses an online basemap. Its fetches must be refused by the fixture.
				if (msg.type() === 'error' && !msg.text().includes('AJAXError: Offline publishing sandbox'))
					unexpected.push(msg.text());
			});
		});
		await context.routeWebSocket(/.*/, (ws) => {
			unexpected.push(ws.url());
			ws.close();
		});
		await context.route(/^https?:/, (route) => {
			const req = route.request();
			const url = new URL(req.url());
			if (
				req.method() !== 'GET' ||
				url.origin !== origin ||
				!/^\/(?:$|assets\/|home\/|atmo\/|edit\/try$|mina\.example\/edit$|did:example:mina\/edit$|p\/mina\.example(?:\/as-mina\.atmo\.example)?$)/.test(
					url.pathname
				)
			) {
				unexpected.push(`${req.method()} ${req.url()}`);
				return route.abort();
			}
			gets++;
			return route.continue();
		});
		const page = await context.newPage();
		page.setDefaultTimeout(6000);
		/** @param {string} name */
		const button = (name) => page.getByRole('button', { name, exact: true });
		/** @param {string} name */
		const item = (name) => page.getByRole('menuitem', { name, exact: true });
		/** @param {string} label */
		const shot = async (label, tab = page) => {
			await tab.evaluate(() => document.fonts.ready);
			await tab.screenshot({ path: join(out, `${width}-${label}.png`), animations: 'disabled' });
		};
		/** @param {string} next */
		const rename = async (next, image = false) => {
			await button('Site settings').click();
			await page.getByRole('dialog').getByLabel('Site name', { exact: true }).fill(next);
			if (image) {
				await page
					.locator('input[aria-label="Choose site picture"]')
					.setInputFiles(
						fileURLToPath(new URL('../../static/home/preview/fruit.webp', import.meta.url))
					);
				await expect(button('Choose Favicon')).toBeEnabled();
			}
			await page.keyboard.press('Escape');
		};
		const ready = page.getByRole('dialog', { name: 'Ready to publish?' });
		const success = page.getByRole('dialog', { name: 'Your site is live!' });
		const confirm = ready.getByRole('button', { name: 'Publish', exact: true });
		const login = button('Continue as @mina.example');
		const claim = page.getByRole('button', { name: /Choose a free address/ });
		const href = phone ? site : `${site}/as-mina.atmo.example`;
		const activity = () => page.evaluate(() => Reflect.get(window, 'activity'));
		/** @param {string} label */
		const publish = async (label) => {
			const first = label === 'success';
			if (first) {
				await confirm.or(button('Try again')).click();
				await expect(success).toBeVisible();
				const heading = success.getByRole('heading', { name: 'Your site is live!' });
				await expect(heading).toBeFocused();
				if (phone) await expect(heading).not.toHaveAttribute('data-reveal');
				else await expect(heading).toHaveAttribute('data-reveal', 'true');
				await expect(page.locator('body > canvas')).toHaveCount(0);
				await expect(success.getByText('Share on Bluesky')).toBeVisible();
				await expect(success.getByAltText('QR code')).toBeVisible();
				await expect(success.getByAltText('Story preview')).toBeVisible();
				await expect(success).toBeInViewport({ ratio: 1 });
				expect(await success.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
					1
				);
				for (const name of ['QR code', 'story image']) {
					const download = page.waitForEvent('download');
					await success.getByRole('link', { name: 'Download ' + name }).click();
					const file = await download;
					await file.saveAs(join(out, width + '-' + file.suggestedFilename()));
				}
				await expect(page.getByText('Changes published', { exact: true })).toHaveCount(0);
			} else {
				await button('Publish changes').click();
				await expect(
					page.getByRole('status').filter({ hasText: 'Changes published' })
				).toBeVisible();
				await expect(success).toHaveCount(0);
				await expect(ready).toHaveCount(0);
				await expect(button('Published')).toBeDisabled();
			}
			const link = page.getByRole('link', {
				name: first ? 'View website' : 'View site',
				exact: true
			});
			await expect(link).toHaveAttribute('href', first ? href : site);
			await expect(button('Copy link')).toBeVisible();
			await expect(page.locator('img[src=""]')).toHaveCount(0);
			await shot(label);
			if (first && !phone) await page.emulateMedia({ reducedMotion: 'reduce' });
			const [tab] = await Promise.all([context.waitForEvent('page'), link.click()]);
			await expect(tab.locator('[data-atmo-site=stored]')).toBeVisible();
			return tab;
		};
		try {
			const home = await page.goto(origin + (phone ? '/?layout=grid' : '/?layout=gallery'));
			const csp = home.headers()['content-security-policy'];
			expect(csp).toContain(`connect-src blob: data: ${origin}/home/`);
			expect(csp).not.toContain('unsafe-eval');
			await button(phone ? 'Start editing: Bento' : 'Start editing: Gallery').click();
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			await rename('Local garden', true);
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			await shot('guest');
			// Use the real hit target: Reset used to intercept the center of Templates.
			if (phone) await button('Templates').tap();
			else await button('Templates').click();
			await expect(button('Back to draft')).toBeVisible();
			await expect(button('Reset')).toBeHidden();
			await button('Back to draft').click();
			await expect(button('Undo')).toBeEnabled();
			const cancel = page.waitForEvent('dialog');
			const click = button('Reset').click();
			const prompt = await cancel;
			expect(prompt.message()).toContain('Reset this sandbox?');
			await prompt.dismiss();
			await click;
			await button('Publish').click();
			await expect(login).toBeVisible();
			await expect(button('Reset')).toBeHidden();
			await shot('login');
			await page.keyboard.press('Escape');
			expect(await page.evaluate(() => sessionStorage.getItem('atmo:publish'))).toBeNull();
			await button('Publish').click();
			const worker = page.waitForResponse(/\/assets\/og\.worker-[\w-]+\.js$/);
			await login.click();
			await expect(ready).toBeVisible();
			const workerPolicy = (await worker).headers()['content-security-policy'];
			expect(workerPolicy).toContain("script-src 'wasm-unsafe-eval'");
			expect(workerPolicy).toContain("connect-src 'none'");
			const blocked = await page.evaluate(async () => {
				const requests = await Promise.allSettled([
					fetch('/api/session', {
						method: 'DELETE',
						headers: { 'x-expected-did': 'did:example:someone-else' }
					}),
					fetch('/home/preview/fruit.webp', { method: 'POST' }),
					fetch('https://offline.example/')
				]);
				return (
					!navigator.share &&
					!window.open('https://offline.example/') &&
					requests.every((result) => result.status === 'rejected')
				);
			});
			expect(blocked).toBe(true);
			await expect(page).toHaveURL(editor);
			await expect(ready).toContainText(`${host}/p/mina.example`);
			await expect(ready.getByAltText('Link preview')).toHaveJSProperty('naturalWidth', 1200);
			await expect(page.locator('html')).toHaveAttribute('data-preview-site', 'Local garden');
			await expect(page.locator('html')).toHaveCSS('color-scheme', phone ? 'dark' : 'light');
			await expect(button('Use this draft')).toHaveCount(0);
			await expect(confirm).toBeEnabled();
			expect(await activity()).toMatchObject({ writes: 0, claims: 0 });
			await shot('ready');
			await button('Back to editing').click();
			await expect(ready).toHaveCount(0);
			await button('Account menu').click();
			await expect(page.getByRole('menu')).toContainText('@mina.example');
			await expect(item('View website')).toHaveCount(0);
			await item('Analytics').click();
			await expect(page.getByText('Analytics aren’t available right now.')).toBeVisible();
			await page.keyboard.press('Escape');
			await button('Preview').click();
			await button('Publish').click();
			await expect(ready).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(button('Edit')).toBeVisible();
			await button('Edit').click();
			await button('Publish').click();
			if (!phone) {
				await claim.click();
				await expect(page.getByText('Available', { exact: true })).toBeVisible();
				await shot('address');
				await button('Not now').click();
				await expect(ready).toBeVisible();
				await claim.click();
				await page.evaluate(() => sessionStorage.setItem('sandbox:refuse-claim', 'yes'));
				await button('Claim address').click();
				await expect(page.getByRole('alert')).toContainText('Could not claim');
				await button('Not now').click();
				await expect(ready).not.toContainText('/as-');
				expect(await activity()).toMatchObject({ writes: 0, claims: 0 });
				await claim.click();
				await button('Claim address').click();
				await expect(ready).toContainText('/as-mina.atmo.example');
				await button('Site icon and link preview').click();
				for (const [label, file] of [
					['Site icon', 'toucan'],
					['Link preview', 'fuji']
				]) {
					const chooser = page.waitForEvent('filechooser');
					await button(`Choose ${label}`).click();
					await (
						await chooser
					).setFiles(
						fileURLToPath(new URL(`../../static/home/preview/${file}.webp`, import.meta.url))
					);
					await expect(button(`Reset ${label}`)).toBeVisible();
				}
				await expect(confirm).toBeEnabled();
				await shot('chosen');
				await button('Site icon and link preview').click();
				await page.emulateMedia({ reducedMotion: 'no-preference' });
				await page.evaluate(() => sessionStorage.setItem('sandbox:refuse-write', 'page.atmo.site'));
				await confirm.click();
				await expect(button('Try again')).toBeVisible();
				await expect(success).toHaveCount(0);
				await expect(ready).toContainText('new site isn’t live yet');
				await expect(ready).not.toContainText('already public');
				await expect(page.locator('body > canvas')).toHaveCount(0);
				await shot('retry');
			} else expect(await activity()).toMatchObject({ writes: 0, claims: 0 });
			const live = await publish('success');
			expect((await activity()).claims).toEqual(phone ? 0 : 1);
			await expect(live.getByText('Local garden', { exact: true }).first()).toBeVisible();
			await expect
				.poll(() =>
					live
						.locator('img')
						.evaluateAll(
							(imgs) =>
								imgs.filter(
									(i) =>
										i instanceof HTMLImageElement && i.src.startsWith('blob:') && i.naturalWidth
								).length
						)
				)
				.toBeGreaterThan(1);
			await expect(live.locator('a[href^="https:"]')).toHaveCount(0);
			await shot('site', live);
			await button('Copy link').click();
			expect(await page.evaluate(() => Reflect.get(window, 'copied'))).toBe(href);
			await success.getByText('Share on Bluesky').click();
			expect(context.pages()).toHaveLength(2);
			await page.keyboard.press('Escape');
			await expect(button('Published')).toBeDisabled();
			await page.reload();
			await expect(button('Published')).toBeDisabled();
			await button('Account menu').click();
			await expect(item('View website')).toHaveAttribute('href', site);
			await item('Share website').click();
			await expect(page.getByRole('dialog')).toContainText(site);
			await page.keyboard.press('Escape');
			await button('Account menu').click();
			await item('Account settings').click();
			await button('Delete website').click();
			await expect(page.getByText(/Could not verify the website records/)).toBeVisible();
			await page.keyboard.press('Escape');
			await rename('Second edition');
			await live.reload();
			await expect(live.getByText('Local garden', { exact: true }).first()).toBeVisible();
			page.on('dialog', (d) => d.accept());
			await page.reload();
			await expect(button('Publish changes')).toBeEnabled();
			if (phone) {
				await page.setViewportSize({ width: 320, height: 640 });
				await expect(button('Publish changes')).toBeInViewport({ ratio: 1 });
				await button('Preview').click();
				await expect(button('Publish changes')).toBeInViewport({ ratio: 1 });
				await shot('narrow-preview');
				await button('Edit').click();
				await page.setViewportSize({ width, height: 844 });
			}
			const updated = await publish('update');
			await expect(updated.getByText('Second edition', { exact: true }).first()).toBeVisible();
			await updated.close();
			await page.goto(origin + '/edit/try');
			await button('Publish').click();
			await button('Open my editor').click();
			await expect(button('Published')).toBeDisabled();
			await expect(ready).toHaveCount(0);
			expect(await activity()).toMatchObject({ reads: 0, writes: 0 });
			if (phone) {
				await button('Account menu').click();
				await item('Sign out').click();
				await page.waitForURL(origin + '/');
			} else await rename('Unsaved change');
			const dbs = await page.evaluate(async () =>
				(await indexedDB.databases()).map((db) => db.name)
			);
			expect(dbs).toHaveLength(3);
			expect(dbs.every((name) => name?.startsWith('atmo-publish-sandbox:'))).toBe(true);
			await button('Reset').click();
			await expect(button('Start editing: Gallery')).toBeVisible();
			await expect(live.getByText('No published page here.')).toBeVisible();
			await button('Start editing: Gallery').click();
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			await expect(page.getByText('Second edition')).toHaveCount(0);
			await shot('reset');
			await live.close();
			await rename('This exact draft');
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			await button('Publish').click();
			await expect(login).toBeVisible();
			if (phone) {
				// Simulate a real edit in another tab during the sign-in round trip.
				const other = await context.newPage();
				await other.goto(origin + '/edit/try');
				await other.getByRole('button', { name: 'Site settings' }).click();
				await other
					.getByRole('dialog')
					.getByLabel('Site name', { exact: true })
					.fill('Different draft');
				await other.keyboard.press('Escape');
				await expect(other.locator('[data-guest-draft=saved]')).toBeVisible();
				await other.close();
				await login.click();
				await expect(page.getByRole('alert')).toContainText('browser draft changed');
				await expect(ready).toHaveCount(0);
				await button('Use this draft').click();
				await expect(button('Publish')).toBeEnabled();
				await expect(ready).toHaveCount(0);
				await button('Publish').click();
				await expect(page.locator('html')).toHaveAttribute('data-preview-site', 'Different draft');
				await button('Back to editing').click();
			} else {
				await page.evaluate(() => sessionStorage.setItem('sandbox:blento', '1'));
				await login.click();
				await expect(button('Continue my draft')).toBeVisible();
				await expect(button('Reuse my Blento')).toBeVisible();
				await expect(button('Start fresh')).toBeVisible();
				expect(await activity()).toEqual({ reads: 0, writes: 0, claims: 0 });
				await shot('choice');
				await button('Continue my draft').click();
				await expect(page.locator('html')).toHaveAttribute('data-preview-site', 'This exact draft');
				await expect(ready).toContainText('atmo.page will show this site instead of your Blento');
				await shot('blento-ready');
				await expect(button('Use this draft')).toHaveCount(0);
				await button('Back to editing').click();
			}
			expect((await activity()).writes).toBe(0);
			await rename('Owner edits');
			// Reload auto-accepts beforeunload. Observe the actual committed owner edit first.
			await expect
				.poll(() =>
					page.evaluate(async () => {
						const open = window.sandboxDatabases.open('page-editor-v3', 1);
						const db = await new Promise(
							(resolve) => (open.onsuccess = () => resolve(open.result))
						);
						const get = db
							.transaction('drafts')
							.objectStore('drafts')
							.get('page.atmo.draft:did:example:mina:site:self');
						db.close();
						return new Promise(
							(resolve) => (get.onsuccess = () => resolve(get.result?.value?.name))
						);
					})
				)
				.toBe('Owner edits');
			await page.reload();
			await expect(button('Publish')).toBeEnabled();
			await button('Site settings').click();
			await expect(page.getByRole('dialog').getByLabel('Site name', { exact: true })).toHaveValue(
				'Owner edits'
			);
			await page.keyboard.press('Escape');
			await page.goto(origin + '/edit/try');
			await button('Publish').click();
			await button('Open my editor').click();
			await expect(page).toHaveURL(origin + '/did:example:mina/edit');
			await expect(button('Publish')).toBeEnabled();
			await expect(ready).toHaveCount(0);
			expect(await activity()).toMatchObject({ reads: 0, writes: 0 });
			await button('Publish').click();
			await expect(page.locator('html')).toHaveAttribute('data-preview-site', 'Owner edits');
			if (!phone) {
				await expect(ready).toContainText('Your original Blento won’t change.');
				await confirm.click();
				await expect(success).toBeVisible();
				await page.keyboard.press('Escape');
			} else await button('Back to editing').click();
			await page.evaluate(() => sessionStorage.removeItem('sandbox:blento'));
			await button('Reset').click();
			await button('Start editing: Gallery').click();
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			await button('Publish').click();
			await expect(login).toBeVisible();
			await page.keyboard.press('Escape');
			await page.goto(origin + '/');
			await button('Sign in').click();
			await login.click();
			await expect(button('Use this draft')).toBeVisible();
			expect(await activity()).toEqual({ reads: 0, writes: 0, claims: 0 });
			await button('Start fresh instead').click();
			await button('Start editing: Blank').click();
			await expect(button('Publish')).toBeEnabled();
			await expect(page.getByRole('dialog')).toHaveCount(0);
			expect(await activity()).toEqual({ reads: 0, writes: 0, claims: 0 });
			await button('Publish').click();
			await expect(ready).toContainText('mina.example');
			await expect(confirm).toBeEnabled();
			expect(await activity()).toEqual({ reads: 0, writes: 0, claims: 0 });
			expect(unexpected).toEqual([]);
			console.log(
				`${width}px: guest, login, owner, publish, update, reset and safety cases OK; ${gets} allowed local GETs; no unexpected requests`
			);
		} catch (error) {
			console.error(page.url(), (await page.locator('body').innerText()).slice(0, 900), unexpected);
			await shot('failure');
			throw error;
		} finally {
			await context.close();
		}
	}
} finally {
	await browser.close();
}
