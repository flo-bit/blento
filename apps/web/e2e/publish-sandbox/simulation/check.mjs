import { chromium, expect } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { origin } from '../options.mjs';
import { fixture, ids } from './fixtures.mjs';
const out = await mkdtemp(join(tmpdir(), 'atmo-simulation-'));
console.log(out);
const browser = await chromium.launch();
try {
	for (const width of [1280, 390]) {
		const context = await browser.newContext({
			viewport: { width, height: 844 },
			isMobile: width === 390,
			hasTouch: width === 390,
			colorScheme: width === 390 ? 'dark' : 'light',
			serviceWorkers: 'block',
			reducedMotion: 'reduce'
		});
		const errors = [];
		const page = await context.newPage();
		page.setDefaultTimeout(5000);
		page.on('pageerror', (error) => {
			console.error(error);
			errors.push(error.message);
		});
		context.on('page', () => errors.push('Unexpected popup'));
		const snapshots = await Promise.all(
			ids.map((_, i) => fixture(i, { failedFeed: i === 2, noProfile: i === 2 }))
		);
		let loads = 0;
		let changed = false;
		await context.routeWebSocket(/.*/, (socket) => {
			errors.push(socket.url());
			socket.close();
		});
		await context.route(/^https?:/, async (route) => {
			const request = route.request();
			const url = new URL(request.url());
			if (
				url.href === origin + '/snapshot' &&
				request.method() === 'POST' &&
				request.frame() === page.mainFrame()
			) {
				loads++;
				const actor = request.headers()['x-actor'];
				const data =
					changed && actor === 'river.example'
						? snapshots[3]
						: snapshots.find((s) => s.handle === actor || s.did === actor);
				if (actor === 'slow.example') {
					await new Promise((r) => setTimeout(r, 500));
					return route.fulfill({ json: snapshots[1] });
				}
				return data ? route.fulfill({ json: data }) : route.fulfill({ status: 502 });
			}
			if (
				url.origin !== origin ||
				request.method() !== 'GET' ||
				// FeedRow briefly mounts local placeholder artwork before the snapshot resolves.
				!/^\/(?:$|assets\/|atmo\/favicon|frame\/|home\/(?:lisbon|leo|corgi)\.webp$)/.test(
					url.pathname
				)
			) {
				errors.push(request.url());
				return route.abort();
			}
			return route.continue();
		});
		const shot = async (label) =>
			page.screenshot({ path: join(out, `${width}-${label}.png`), animations: 'disabled' });
		const button = (name) => page.getByRole('button', { name, exact: true });
		const input = page.getByPlaceholder('Public handle or DID');
		const lookup = async (actor) => {
			await input.fill(actor);
			await button('Load').click();
		};
		const frame = page.frameLocator('iframe.current');
		const action = (name) => frame.getByRole('button', { name, exact: true });
		const switcher = page.getByRole('button', { name: /Simulation/ });
		try {
			await page.goto(origin);
			// Check the real listener using only invalid input, never a resolvable handle.
			const invalid = {
				origin,
				'sec-fetch-site': 'same-origin',
				'x-simulation': 'snapshot',
				'x-actor': 'not a handle'
			};
			for (const [headers, status] of [
				[invalid, 400],
				[{ ...invalid, origin: 'https://other.example' }, 403],
				[{ ...invalid, host: 'other.example' }, 403],
				[{ ...invalid, cookie: 'dummy=1' }, 403]
			]) {
				const result = await context.request.post(origin + '/snapshot', { headers });
				expect(result.status()).toBe(status);
			}
			await input.fill('river.example');
			expect(loads).toBe(0);
			await button('Load').click();
			await button('Open website').click();
			await action('Site settings').waitFor();
			await shot('editor');
			expect(
				await frame.locator('body').evaluate(async () => {
					const results = await Promise.allSettled([
						fetch('/snapshot', { method: 'POST' }),
						fetch('/api/session', { method: 'DELETE' }),
						fetch('https://outside.example')
					]);
					return (
						results.every((r) => r.status === 'rejected') &&
						!window.open('https://outside.example') &&
						!navigator.share
					);
				})
			).toBe(true);
			await action('Add').click();
			await frame.locator('[title="On your account"]').first().waitFor();
			await shot('add');
			await frame.getByText('Posts', { exact: true }).first().click();
			await frame.getByText('Studio day').waitFor();
			await shot('posts');
			await frame.getByText('Photos', { exact: true }).click();
			await expect(frame.locator('img[src^="blob:"]').last()).toBeVisible();
			await frame.getByText('Recent photos', { exact: true }).click();
			const insert = async (tile, label, ownerItem) => {
				await action('Add').click();
				await frame.locator('[data-tile]').filter({ hasText: tile }).first().click();
				if (ownerItem) await frame.getByText(ownerItem, { exact: true }).first().waitFor();
				await frame.getByText(label, { exact: true }).first().click();
			};
			await insert('Posts', 'Recent posts');
			await insert('Articles', 'Recent articles', 'River news');
			await insert('Events', 'Upcoming events', 'Gallery opening');
			// Check real sections after PageEditor’s 900 ms preview refresh, not picker rows.
			const feeds = async (target) => {
				await expect(target.getByText('Studio day', { exact: true })).toHaveCount(1);
				await expect(target.getByText('Gallery opening', { exact: true }).first()).toBeVisible();
				await expect(target.locator('.writing[data-feed-layout="featured"]')).toContainText(
					'First River Essay'
				);
				// Six images across two posts; Recent photos requests only five.
				await expect(target.locator('[data-media-id] img[data-photo][src^="blob:"]')).toHaveCount(
					5
				);
			};
			await page.waitForTimeout(1500);
			await feeds(frame);
			await shot('feeds');
			const siteName = frame.getByRole('dialog').getByLabel('Site name', { exact: true });
			const rename = async (value) => {
				await action('Site settings').click();
				await siteName.fill(value);
				await siteName.press('Escape');
				await siteName.waitFor({ state: 'hidden' });
			};
			await rename('Local River');
			await action('Undo').click();
			await action('Redo').click();
			await action('Preview').click();
			await action('Edit').waitFor();
			await feeds(frame);
			await shot('preview');
			await action('Edit').click();
			await action('Publish changes').click();
			await frame.getByText('Changes published', { exact: false }).first().waitFor();
			await button('View site').click();
			const view = page.frameLocator('iframe[title="Local publication"]');
			await view.getByText('Local River', { exact: true }).first().waitFor();
			await feeds(view);
			await shot('published');
			await view.getByText('About', { exact: true }).first().click();
			await expect
				.poll(() => page.frames().some((f) => f.url().endsWith('/view/about')))
				.toBe(true);
			await button('Edit').click();
			await rename('Unpublished River');
			await switcher.click();
			await lookup(ids[1]);
			await button('Import Blento').click();
			await expect(switcher).toContainText('sky.example');
			await action('Site settings').waitFor();
			await shot('legacy');
			await frame.getByText(/1 card couldn’t be copied/).waitFor();
			await expect(action('Publish')).toBeDisabled();
			await action('Got it').click();
			await expect(action('Publish')).toBeEnabled();
			await switcher.click();
			await lookup('new.example');
			await page.getByText('Bluesky profile unavailable').waitFor();
			await button('Start blank').click();
			await expect(switcher).toContainText('new.example');
			await action('Site settings').waitFor();
			await shot('blank');
			await insert('Posts', 'Recent posts');
			await page.waitForTimeout(1500);
			await frame.getByText('Preview unavailable.', { exact: true }).first().waitFor();
			await action('Preview').click();
			await frame.getByText('Preview unavailable.', { exact: true }).first().waitFor();
			await shot('unavailable');
			await action('Edit').click();
			await rename('New page');
			await action('Publish').click();
			await frame.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click();
			await action('View website').click();
			await view.getByText('New page', { exact: true }).first().waitFor();
			await view.getByText('Preview unavailable.', { exact: true }).first().waitFor();
			await button('Edit').click();
			await switcher.click();
			await lookup('missing.example');
			await page.getByRole('alert').waitFor();
			await lookup('slow.example');
			await lookup('river.example');
			await button('Resume local').waitFor();
			await page.waitForTimeout(600);
			await button('Resume local').click();
			await action('Site settings').click();
			await expect(siteName).toHaveValue('Unpublished River');
			await page.keyboard.press('Escape');
			await switcher.click();
			changed = true;
			await lookup('river.example');
			await page.getByText(/now resolves to a different DID/).waitFor();
			await shot('accounts');
			const row = (handle) => page.locator('article').filter({ hasText: handle });
			// Reload the original independent did:web repository, not the reassigned handle.
			await row(ids[0]).getByText('Reload public data').click();
			await button('Resume local').waitFor();
			await expect(input).toHaveValue(ids[0]);
			page.once('dialog', (dialog) => dialog.accept());
			await row('new.example').getByText('Reset local changes').click();
			await expect(switcher).toContainText('new.example');
			await button('View site').click();
			await view.getByText('No local publication yet.').waitFor();
			await switcher.click();
			page.once('dialog', (dialog) => dialog.accept());
			await row('new.example').getByText('Forget').click();
			await expect(row('new.example')).toHaveCount(0);
			await row('river.example').getByText('@river.example').click();
			await expect(switcher).toContainText('river.example');
			page.once('dialog', (dialog) => dialog.accept());
			await page.reload();
			await action('Site settings').click();
			await expect(siteName).toHaveValue('Unpublished River');
			await page.keyboard.press('Escape');
			await button('View site').click();
			await view.getByText('Local River', { exact: true }).first().waitFor();
			await feeds(view);
			expect(errors).toEqual([]);
			console.log(
				`${width}px: editing, publishing, offline content, switching and reset passed without unexpected requests.`
			);
		} catch (error) {
			console.log(await page.locator('body').innerText());
			for (const f of page.frames().slice(1))
				console.log(f.url(), (await f.locator('body').innerText()).slice(0, 700));
			await shot('error');
			throw error;
		}
		await context.close();
	}
} finally {
	await browser.close();
}
