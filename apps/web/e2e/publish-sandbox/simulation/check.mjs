import { chromium, expect } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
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
		// Old snapshots advertise reading sources but have no saved records for them.
		snapshots[1].collections.push(
			'network.cosmik.collection',
			'at.margin.bookmark',
			'social.popfeed.feed.review'
		);
		const rich = snapshots[0];
		const sky = snapshots[1];
		const legacyHome = {
			uri: `at://${sky.did}/site.standard.publication/blento.self`,
			cid: rich.records['site.standard.publication'][0].cid,
			value: {
				$type: 'site.standard.publication',
				name: 'Original Sky site',
				url: 'https://sky.blento.app'
			}
		};
		sky.collections.push('site.standard.publication');
		sky.records['site.standard.publication'] = [legacyHome];
		const cid = Object.keys(rich.images)[0];
		rich.feed[0].post.record.embed = {
			$type: 'app.bsky.embed.images',
			images: [
				{
					image: { $type: 'blob', ref: { $link: cid }, mimeType: 'image/webp', size: 1024 },
					alt: 'Snapshot fruit'
				}
			]
		};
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
				!/^\/(?:$|assets\/|atmo\/favicon|frame\/|home\/(?:preview\/[a-z0-9-]+|lisbon|leo|corgi)\.webp$)/.test(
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
			await expect(action('Templates')).toHaveCount(0);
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
			const openReading = async (label) => {
				await action('Add').click();
				await frame.locator('[data-tile]').filter({ hasText: label }).first().click();
			};
			await openReading('Collections');
			await action('River books').waitFor();
			await shot('collections');
			await action('Back').click();
			await frame.locator('[data-tile]').filter({ hasText: 'Collections' }).first().click();
			await action('River books').click();
			await frame.getByText('Reading by the water').first().waitFor();
			await openReading('Collections');
			const address = frame.getByLabel('Collection URL', { exact: true });
			await address.fill('https://other.example');
			await frame
				.locator('[data-integration="collections"]')
				.getByRole('button', { name: 'Add' })
				.click();
			await frame.getByText('Enter a Semble collection link.').waitFor();
			await address.fill('https://semble.so/profile/river.example/collections/notes');
			await address.press('Enter');
			await frame.getByText('No cards in this collection yet.').first().waitFor();
			await action('Add').click();
			await frame
				.getByLabel('Search, or paste a link')
				.fill('https://semble.so/profile/river.example/collections/books');
			await frame.getByText('Add as Link', { exact: true }).waitFor();
			await frame.getByText('Add as Semble collection', { exact: true }).click();
			await expect(frame.getByText('Reading by the water')).toHaveCount(2);
			await action('Undo').click();
			await openReading('Reviews');
			await frame.getByText('The River Movie').first().waitFor();
			await openReading('Highlights');
			await frame.getByText('River bookmark').first().waitFor();
			await shot('reading');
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
			for (const text of [
				'Reading by the water',
				'River bookmark',
				'The River Movie',
				'River notes'
			])
				await view.getByText(text).first().waitFor();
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
			await frame.getByRole('dialog', { name: '1 card couldn’t be copied' }).waitFor();
			await shot('legacy');
			// Reload the unchanged import base even if the public legacy home has since changed.
			legacyHome.value.name = 'Replacement Sky site';
			await switcher.click();
			await lookup(ids[1]);
			await button('Update reading data').click();
			await page.getByText(/Draft kept/).waitFor();
			await page.reload();
			await action('Got it').click();
			await action('Site settings').click();
			await expect(siteName).toHaveValue('Original Sky site');
			await siteName.press('Escape');
			await expect(action('Publish')).toBeEnabled();
			await openReading('Collections');
			await frame.getByText('Collections unavailable').waitFor();
			await expect(action('River books')).toHaveCount(0);
			await frame.locator('[data-picker-header]').getByLabel('Close').click();
			await openReading('Reviews');
			await frame.getByText('Reviews unavailable').waitFor();
			await openReading('Highlights');
			await frame.getByText('Highlights unavailable').waitFor();
			await switcher.click();
			await lookup('new.example');
			await page.getByText('Bluesky profile unavailable').waitFor();
			await button('Start blank').click();
			await expect(switcher).toContainText('new.example');
			await action('Site settings').waitFor();
			await shot('blank');
			await openReading('Collections');
			await frame.getByText('No collections yet').waitFor();
			await expect(action('River books')).toHaveCount(0);
			await frame.locator('[data-picker-header]').getByLabel('Close').click();
			await openReading('Highlights');
			await frame.getByText('No margin entries yet.').waitFor();
			await action('Undo').click();
			await openReading('Reviews');
			await frame.getByText('Review on Popfeed').first().waitFor();
			await action('Undo').click();
			// Simulate a slow picture compression after closing the settings sheet.
			const picture = frame.getByLabel('Choose site picture', { exact: true });
			await picture.evaluate(() => {
				const original = HTMLCanvasElement.prototype.toBlob;
				HTMLCanvasElement.prototype.toBlob = function (...args) {
					HTMLCanvasElement.prototype.toBlob = original;
					window.finishPicture = () => original.apply(this, args);
				};
			});
			await picture.setInputFiles(
				resolve(import.meta.dirname, '../../../static/home/preview/fruit.webp')
			);
			await expect.poll(() => picture.evaluate(() => !!window.finishPicture)).toBe(true);
			await expect(action('Templates')).toHaveCount(0);
			await picture.evaluate(() => window.finishPicture());
			await action('Templates').click();
			await action('Feed').press('Enter');
			await expect(frame.locator('[data-template-sample]')).toContainText('Example posts');
			await action('Start editing: Feed').click();
			await action('Switch template').click();
			await expect(action('Edit feed')).toBeVisible();
			await expect(frame.locator('[data-template-sample]')).toContainText('Not published');
			await action('Preview').click();
			await expect(frame.locator('[data-template-sample]')).toHaveCount(0);
			await action('Edit').click();
			await action('Undo').click();
			await action('Templates').click();
			await action('Links').press('Enter');
			await expect(frame.locator('[data-layout="links"]')).toContainText('new.example');
			await expect(frame.locator('[data-layout="links"]')).not.toContainText('River Lane');
			await action('Start editing: Links').click();
			await action('Cancel').click();
			await action('Back to draft').click();
			await action('Site settings').waitFor();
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
			rich.records['social.popfeed.feed.review'][0].value.title = 'New River Movie';
			const pub = rich.records['site.standard.publication'][0];
			const essay = rich.records['site.standard.document'][0];
			const uri = `at://${rich.did}/site.standard.publication/notes`;
			rich.records['site.standard.publication'].push({
				...pub,
				uri,
				value: { ...pub.value, name: 'New River Notes', url: 'https://notes.example' }
			});
			rich.records['site.standard.document'].push({
				...essay,
				uri: essay.uri + '2',
				value: { ...essay.value, title: 'Second essay', site: uri }
			});
			await lookup(ids[0]);
			await button('Update reading data').click();
			await page.getByText(/Draft kept/).waitFor();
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
			await openReading('Articles');
			await action('New River Notes').waitFor();
			await expect(action('Empty blog')).toHaveCount(0);
			await frame.locator('[data-picker-header]').getByLabel('Close').click();
			await button('View site').click();
			await view.getByText('Local River', { exact: true }).first().waitFor();
			await feeds(view);
			await view.getByText('New River Movie').first().waitFor();
			await switcher.click();
			await lookup(ids[0]);
			await button('Resume local').waitFor();
			page.once('dialog', (dialog) => dialog.accept());
			await button('Start blank').click();
			await action('Templates').click();
			await expect(action('Start editing: Bento')).toBeVisible();
			await expect(action('Blank')).toHaveCount(0);
			await action('Links').press('Enter');
			const links = frame.locator('[data-layout="links"]');
			await expect(links).toContainText('First River Essay');
			await expect(links).toContainText('Gallery opening');
			await action('Start editing: Links').click();
			await action('Switch template').click();
			await expect(frame.locator('[data-template-examples]').first()).toContainText('Page source');
			await frame.getByText('First River Essay', { exact: true }).first().waitFor();
			await rename('Manual edit');
			await action('Templates').click();
			await action('Bento').press('Enter');
			await expect(frame.locator('[data-layout="grid"]')).toContainText('River Lane');
			await action('Start editing: Bento').click();
			await action('Cancel').click();
			await action('Back to draft').click();
			await action('Site settings').click();
			await expect(siteName).toHaveValue('Manual edit');
			await siteName.press('Escape');
			await action('Templates').click();
			await action('Links').press('Enter');
			await expect(links).toBeVisible();
			await action('Gallery').press('Enter');
			await expect(
				frame.locator('[data-layout="gallery"] img[alt="Snapshot fruit"]').first()
			).toBeVisible();
			await action('Start editing: Gallery').click();
			await action('Switch template').click();
			await expect(frame.locator('[data-template-examples]').first()).toBeVisible();
			await expect(frame.locator('[data-template-examples]').first()).toContainText('Photos 2–6');
			await shot('personal');
			await action('Preview').click();
			await expect(frame.locator('[data-template-examples]')).toHaveCount(0);
			await expect(frame.locator('img[alt="Snapshot fruit"]').first()).toBeVisible();
			await action('Edit').click();
			await action('Publish').click();
			await frame.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click();
			await action('View website').click();
			await expect(view.locator('img[alt="Snapshot fruit"]').first()).toBeVisible();
			await expect(view.locator('[data-template-examples]')).toHaveCount(0);
			await button('Edit').click();
			await expect(frame.locator('[data-template-examples]').first()).toContainText('Photos 2–6');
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
