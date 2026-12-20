import { expect, test, type Page } from '@playwright/test';
import { blankDocument, blankSection } from '@atmo-dev/kit/page-editor/core';

test.skip(!!process.env.E2E_PDS, 'Local fictional owner only.');
const did = 'did:example:owner';
const index = `page.atmo.draft:${did}:index`;
const siteKey = `page.atmo.draft:${did}:site:self`;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const action = (page: Page) => page.getByRole('menuitem', { name: /Discard unpublished changes/ });
const dialog = (page: Page) => page.getByRole('dialog', { name: /Discard unpublished changes/ });
const ready = (page: Page) => page.locator('[data-page-editor=v3][data-ready]');
const name = (page: Page) => page.getByLabel('Site name', { exact: true });

async function open(page: Page, baseURL: string | undefined, extra = '') {
	const origin = new URL(baseURL!).origin;
	if (new URL(origin).hostname !== '127.0.0.1') throw Error('Local Vite only');
	const fresh = blankDocument(did, '3lcqwrgw7yy22');
	fresh.origin = 'stored';
	fresh.site.cid = 'published-elsewhere';
	fresh.site.value.name = 'New publication';
	fresh.pages[0].cid = 'fresh-home';
	fresh.pages[0].value.sections = [blankSection('grid', 'grid')];
	const log = { errors: [] as string[], reads: 0, session: did, offline: false };
	page.on('pageerror', (error) => log.errors.push(error.message));
	await page.routeWebSocket(/.*/, () => {});
	await page.route(/^https?:/, async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		const path = url.pathname;
		if (url.origin !== origin || path === '/api/csp-report') return route.abort();
		if (path.endsWith('/previewPage') || path.endsWith('/previewShareCards'))
			return route.fulfill({ status: 503, json: {} });
		if (request.method() !== 'GET') {
			log.errors.push(`${request.method()} ${path}`);
			return route.abort();
		}
		if (path === '/src/routes/edit/try/+page.svelte' && extra !== '&guest')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/OwnerEditor.svelte'`
			});
		if (path === '/api/session') return route.fulfill({ json: { did: log.session } });
		if (path === '/api/subdomain' || path === '/api/activate-domain/v3')
			return route.fulfill({ json: {} });
		if (path === '/api/editor/published') {
			log.reads++;
			if (request.headers()['x-expected-did'] !== did) log.errors.push('wrong owner');
			return route.fulfill(log.offline ? { status: 503, json: {} } : { json: fresh });
		}
		return route.continue();
	});
	// Interactive owner controls need write eligibility. All writes are
	// intercepted above and the underlying server remains write-disabled.
	await page.goto(extra === '&publish' ? '/edit/try' : '/edit/try?discard' + extra);
	await expect(ready(page)).toBeAttached({ timeout: 45000 });
	return log;
}

async function rename(page: Page) {
	await button(page, 'Site settings').click();
	await name(page).fill('Local edits');
	await page.keyboard.press('Escape');
}
async function review(page: Page) {
	await button(page, 'Account menu').click();
	await action(page).click();
	await expect(dialog(page)).toBeVisible();
}
async function drafts(page: Page) {
	return page.evaluate(async (key) => {
		const db = await new Promise<IDBDatabase>((resolve) => {
			const request = indexedDB.open('page-editor-v3');
			request.onsuccess = () => resolve(request.result);
		});
		const store = db.transaction('drafts').objectStore('drafts');
		const get = (k: string) =>
			new Promise<unknown>((resolve) => {
				const request = store.get(k);
				request.onsuccess = () => resolve(request.result);
			});
		const keys = ((await get(key)) ?? []) as string[];
		const result = await Promise.all(
			keys.map(async (k) => {
				const row = (await get(k)) as { revision: string; siteBytes?: ArrayBuffer[] };
				return { key: k, revision: row.revision, media: row.siteBytes?.length ?? 0 };
			})
		);
		db.close();
		return result;
	}, index);
}

for (const width of [1280, 320]) {
	test(`owner discards pages and media, not the live site, at ${width}px`, async ({
		page,
		baseURL
	}, info) => {
		await page.setViewportSize({ width, height: 720 });
		await page.emulateMedia({
			colorScheme: width === 320 ? 'dark' : 'light',
			reducedMotion: 'reduce'
		});
		const log = await open(page, baseURL);
		await button(page, 'Account menu').click();
		await expect(action(page)).toHaveCount(0);
		await page.keyboard.press('Escape');
		await rename(page);
		await page
			.locator('input[accept="image/png,image/jpeg,image/webp,image/gif"]')
			.first()
			.setInputFiles('static/home/corgi.webp');
		await expect.poll(() => drafts(page)).toMatchObject([{ key: siteKey, media: 1 }]);
		await button(page, 'Write text').click();
		await page.locator('[data-node] [contenteditable=true]').fill('Local text');
		await page.keyboard.press('Escape');
		if (width > 768) {
			await button(page, 'Structure').click();
			await button(page, 'Add page').click();
			await page.getByLabel('Page title').fill('Studio');
			await page
				.locator('form')
				.filter({ has: page.getByLabel('Page title') })
				.getByRole('button', { name: 'Add page', exact: true })
				.click();
			await expect.poll(async () => (await drafts(page)).length).toBe(3);
		}
		await page.reload();
		await expect(ready(page)).toBeAttached();
		await expect(page.locator('[data-node]').filter({ hasText: 'Local text' })).toBeVisible();
		await review(page);
		await expect(button(page, 'Cancel')).toBeFocused();
		await expect(dialog(page)).toContainText('every page');
		await expect(dialog(page)).toContainText('local media');
		await expect(dialog(page)).toContainText('live website won’t change');
		await expect(button(page, 'Discard changes')).toBeInViewport({ ratio: 1 });
		await page.screenshot({ path: info.outputPath('confirm.png') });
		const before = await drafts(page);
		await button(page, 'Cancel').click();
		await expect(button(page, 'Account menu')).toBeFocused();
		expect(log.reads).toBe(0);
		expect(await drafts(page)).toEqual(before);
		await review(page);
		await button(page, 'Discard changes').click();
		await expect(dialog(page)).toHaveCount(0);
		await expect(ready(page)).toBeAttached();
		expect(log.reads).toBe(1);
		expect(await drafts(page)).toEqual([]);
		await expect(button(page, 'Undo')).toBeDisabled();
		await expect(button(page, 'Redo')).toBeDisabled();
		await button(page, 'Site settings').click();
		await expect(name(page)).toHaveValue('New publication');
		await page.keyboard.press('Escape');
		await page.reload();
		await expect(ready(page)).toBeAttached();
		await expect(page.getByText('Local text')).toHaveCount(0);
		await button(page, 'Account menu').click();
		await expect(action(page)).toHaveCount(0);
		expect(await drafts(page)).toEqual([]);
		expect(log.errors).toEqual([]);
	});
}

test('discard never restores a released address from the original route data', async ({
	page,
	baseURL
}) => {
	const log = await open(page, baseURL, '&publish');
	await rename(page);
	await button(page, 'Site settings').click();
	await button(page, 'Domains').click();
	await expect(button(page, 'Clear old draft address')).toBeVisible();
	await page.keyboard.press('Escape');
	await review(page);
	await button(page, 'Discard changes').click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(ready(page)).toBeAttached();
	await button(page, 'Account menu').click();
	await expect(page.getByRole('menuitem', { name: 'View website' })).toHaveAttribute(
		'href',
		`${baseURL}/p/owner.example`
	);
	expect(log.errors).toEqual([]);
});

test('read failure, changed session and aborted storage all preserve local changes', async ({
	page,
	baseURL
}) => {
	const log = await open(page, baseURL);
	await rename(page);
	await review(page);
	const before = await drafts(page);
	log.offline = true;
	await button(page, 'Discard changes').click();
	await expect(dialog(page).getByRole('alert')).toContainText('Couldn’t load');
	log.offline = false;
	log.session = 'did:example:other';
	await button(page, 'Discard changes').click();
	await expect(dialog(page).getByRole('alert')).toContainText('sign-in changed');
	log.session = did;
	await page.evaluate(() => {
		const remove = IDBObjectStore.prototype.delete;
		IDBObjectStore.prototype.delete = function (key) {
			const request = remove.call(this, key);
			request.onsuccess = () => this.transaction.abort();
			return request;
		};
	});
	await button(page, 'Discard changes').click();
	await expect(dialog(page).getByRole('alert')).toContainText('Nothing was discarded');
	expect(await drafts(page)).toEqual(before);
	await button(page, 'Cancel').click();
	await page.reload();
	await expect(ready(page)).toBeAttached();
	await button(page, 'Site settings').click();
	await expect(name(page)).toHaveValue('Local edits');
	expect(log.errors).toEqual([]);
});

test('a newer revision in a second tab survives the first tab’s confirmation', async ({
	page,
	baseURL,
	context
}) => {
	const log = await open(page, baseURL);
	await rename(page);
	await review(page);
	const second = await context.newPage();
	await open(second, baseURL);
	await button(second, 'Site settings').click();
	await expect(name(second)).toHaveValue('Local edits');
	await name(second).fill('Later draft');
	await second.keyboard.press('Escape');
	await button(page, 'Discard changes').click();
	await expect(dialog(page).getByRole('alert')).toContainText('Nothing was discarded');
	await second.reload();
	await expect(ready(second)).toBeAttached();
	await button(second, 'Site settings').click();
	await expect(name(second)).toHaveValue('Later draft');
	expect(log.errors).toEqual([]);
});

test('a tab without further edits cannot publish after another tab discards its draft', async ({
	context,
	page,
	baseURL
}) => {
	const log = await open(page, baseURL, '&publish');
	await rename(page);
	await expect.poll(async () => (await drafts(page)).length).toBe(1);
	const second = await context.newPage();
	const log2 = await open(second, baseURL);
	await review(second);
	await button(second, 'Discard changes').click();
	await expect(dialog(second)).toHaveCount(0);
	await button(page, 'Publish changes').click();
	await expect(page.getByRole('alert')).toContainText('discarded in another tab');
	await expect(page.getByRole('alert')).toContainText('reload before publishing');
	await expect(button(page, 'Publish changes')).toBeDisabled();
	await button(page, 'Site settings').click();
	await expect(name(page)).toHaveValue('Local edits');
	expect(await drafts(page)).toEqual([]);
	expect([...log.errors, ...log2.errors]).toEqual([]);
});

for (const origin of ['blank', 'legacy'] as const)
	test(`publication elsewhere retires an orphaned ${origin} choice before discard or site deletion`, async ({
		page,
		baseURL
	}) => {
		const log = await open(page, baseURL);
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		doc.origin = origin;
		const module = '/src/lib/page-editor/drafts.ts';
		await page.evaluate(
			async ({ module, doc }) => {
				const { startingPoint } = await import(module);
				await startingPoint(doc.did, { doc });
			},
			{ module, doc }
		);
		await page.reload();
		await expect(ready(page)).toBeAttached();
		// The same lookup that a blank editor uses after Delete website.
		const lookup = () =>
			page.evaluate(
				async ({ module, did }) => {
					const { startingPoint } = await import(module);
					return (await startingPoint(did)).base;
				},
				{ module, did }
			);
		expect(await lookup()).toBeUndefined();
		await rename(page);
		await review(page);
		await button(page, 'Discard changes').click();
		await expect(dialog(page)).toHaveCount(0);
		expect(await drafts(page)).toEqual([]);
		expect(await lookup()).toBeUndefined();
		expect(log.errors).toEqual([]);
	});

test('a guest draft in the same browser stays independent of owner discard', async ({
	context,
	page,
	baseURL
}) => {
	const guest = await context.newPage();
	await open(guest, baseURL, '&guest');
	await button(guest, 'Start editing: Blank').click();
	const guestName = guest.getByRole('textbox', { name: 'Site name' });
	await guestName.fill('Guest garden');
	await expect(guest.locator('[data-guest-draft=saved]')).toBeAttached();
	await expect(button(guest, 'Account menu')).toHaveCount(0);
	const log = await open(page, baseURL);
	await rename(page);
	await review(page);
	await button(page, 'Discard changes').click();
	await expect(dialog(page)).toHaveCount(0);
	await guest.reload();
	await expect(guestName).toHaveValue('Guest garden');
	expect(log.errors).toEqual([]);
});

test('an unpublished Blento copy never offers owner discard', async ({ page, baseURL }) => {
	const log = await open(page, baseURL, '&legacy');
	await rename(page);
	await button(page, 'Account menu').click();
	await expect(action(page)).toHaveCount(0);
	expect(log.reads).toBe(0);
	expect(log.errors).toEqual([]);
});
