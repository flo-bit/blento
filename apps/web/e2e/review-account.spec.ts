import { test, expect, type Page } from '@playwright/test';

test.skip(!!process.env.E2E_PDS, 'The fictional owner belongs to the offline guest suite only.');

// The real editor with a fictional route payload. No OAuth, real registrations or writes:
// only GETs to the local Vite server can leave this context.
const did = 'did:example:owner';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const item = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true });
const menu = (page: Page) => button(page, 'Account menu').click();
const domains = async (page: Page) => {
	await button(page, 'Site settings').click();
	await button(page, 'Domains').click();
};
// SvelteKit's remote envelope for a flat result, with devalue references.
function remote(result: Record<string, unknown>) {
	const keys = Object.keys(result).map((key, i) => [key, i + 2]);
	return {
		type: 'result',
		data: JSON.stringify([{ _: 1 }, Object.fromEntries(keys), ...Object.values(result)])
	};
}
async function open(
	page: Page,
	baseURL: string | undefined,
	mode: 'owner' | 'guest' | 'blank' = 'owner'
) {
	const origin = new URL(baseURL!).origin;
	if (new URL(origin).hostname !== '127.0.0.1') throw Error('Local Vite only');
	const log = {
		unexpected: [] as string[],
		calls: [] as string[],
		session: did,
		free: mode === 'blank' ? '' : 'mygarden',
		active: null as string | null,
		published: '',
		remaining: '',
		rejectDelete: false,
		logoutFailed: true
	};
	page.on('pageerror', (e) => log.unexpected.push(e.message));
	await page.routeWebSocket(/.*/, () => {});
	await page.route(/^https?:/, async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		const path = url.pathname;
		const method = request.method();
		if (url.origin !== origin || path === '/api/csp-report') return route.abort();
		if (mode !== 'guest' && path === '/src/routes/edit/try/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/OwnerEditor.svelte'`
			});
		if (path === `/${did}/og.jpg` && method === 'GET')
			return route.fulfill({
				path: 'src/lib/og/fixtures/bento-bento.jpg',
				contentType: 'image/jpeg'
			});
		if (path === '/api/session' && method === 'GET')
			return route.fulfill({ json: { did: log.session } });
		if (path === '/api/session' && method === 'DELETE') {
			if (request.headers()['x-expected-did'] !== log.session)
				return route.fulfill({ status: 409, json: { ok: false } });
			log.calls.push('logout');
			return route.fulfill({
				status: log.logoutFailed ? 503 : 200,
				json: { ok: !log.logoutFailed }
			});
		}
		if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<p>Home</p>' });
		if (path.startsWith('/_app/remote/')) {
			const call = path.split('/').pop()!;
			// Opening settings also draws link previews. They are not account actions.
			if (call === 'previewShareCards') return route.fulfill({ status: 503, json: {} });
			log.calls.push(call);
			if (call === 'editorViews')
				return route.fulfill({ json: remote({ available: true, day: 5, week: 29, month: 106 }) });
			if (call === 'prepareSiteDeletion')
				return route.fulfill({
					json: remote({
						did,
						revision: 'a'.repeat(64),
						pages: 3,
						legacyRecords: 5,
						total: 9,
						hasSite: true
					})
				});
			if (call === 'deleteSite')
				return route.fulfill(
					log.rejectDelete ? { status: 409, json: {} } : { json: remote({ deleted: 9 }) }
				);
			if (call === 'previewPage') return route.fulfill({ status: 503, json: {} });
		}
		if (path === '/api/subdomain' || path === '/api/activate-domain/v3') {
			if (request.headers()['x-expected-did'] !== did) log.unexpected.push('wrong owner');
			if (path === '/api/subdomain') {
				if (method === 'GET')
					return route.fulfill({
						json: url.searchParams.has('name') ? { available: true } : { name: log.free }
					});
				if (request.headers()['x-previous-name'] !== (log.free || '-'))
					log.unexpected.push('stale name');
				log.free = method === 'POST' ? request.postDataJSON().name : '';
				return route.fulfill({ json: { name: log.free || undefined } });
			}
			if (method === 'GET')
				return route.fulfill({
					json: { active: log.active, published: log.published, remaining: log.remaining }
				});
			const { action, domain, previous } = request.postDataJSON();
			if (previous !== log.active) log.unexpected.push('stale binding');
			log.calls.push(action);
			if (action === 'activate') log.active = domain;
			if (action === 'cleanup') log.remaining = '';
			if (action === 'disconnect') log.active = null;
			return route.fulfill({ json: { success: true } });
		}
		if (method !== 'GET') {
			log.unexpected.push(path);
			return route.abort();
		}
		return route.continue();
	});
	await page.goto('/edit/try' + (mode === 'blank' ? '?blank' : ''));
	await expect(page.locator('[data-page-editor=v3][data-ready]')).toBeAttached({ timeout: 45000 });
	return log;
}

test('sharing with a local edit uses the published title and address', async ({
	page,
	baseURL
}) => {
	await page.addInitScript(() => {
		const draw = CanvasRenderingContext2D.prototype.fillText;
		CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
			if (this.canvas.height === 1920)
				document.body.dataset.story = (document.body.dataset.story ?? '') + text;
			draw.call(this, text, ...args);
		};
	});
	const log = await open(page, baseURL);
	await button(page, 'Site settings').click();
	await page
		.getByRole('dialog')
		.getByLabel('Site name', { exact: true })
		.fill('Private draft title');
	await page.keyboard.press('Escape');
	await menu(page);
	await item(page, 'Share website').click();
	const dialog = page.getByRole('dialog', { name: 'Share website' });
	await expect(dialog).toContainText('https://mygarden.atmo.page/');
	await expect(dialog.getByAltText('Story preview')).toBeVisible();
	await expect(dialog.getByAltText('QR code')).toBeVisible();
	await expect(page.locator('body')).toHaveAttribute('data-story', 'Gardenmygarden.atmo.page');
	expect(log.unexpected).toEqual([]);
});

test('Preview keeps the owner publish action and its eligibility on a narrow phone', async ({
	page,
	baseURL
}) => {
	await page.setViewportSize({ width: 320, height: 640 });
	const log = await open(page, baseURL);
	await button(page, 'Preview').click();
	await expect(button(page, 'Published')).toBeDisabled();
	await expect(button(page, 'Published')).toBeInViewport({ ratio: 1 });
	await button(page, 'Edit').click();
	await button(page, 'Write text').click();
	await page.locator('[data-node] [contenteditable=true]').fill('Nights in the garden');
	await page.keyboard.press('Escape');
	await expect(button(page, 'Publish changes')).toBeEnabled();
	await button(page, 'Preview').click();
	await expect(button(page, 'Publish changes')).toBeEnabled();
	await expect(button(page, 'Publish changes')).toBeInViewport({ ratio: 1 });
	await button(page, 'Edit').click();
	expect(log.unexpected).toEqual([]);
});

for (const width of [1280, 320])
	test(`owner menu, analytics and deliberate deletion at ${width}px`, async ({
		page,
		baseURL
	}, info) => {
		await page.setViewportSize({ width, height: 780 });
		await page.emulateMedia({
			colorScheme: width === 320 ? 'dark' : 'light',
			reducedMotion: 'reduce'
		});
		const log = await open(page, baseURL);
		const trigger = button(page, 'Account menu');
		await expect(trigger).toBeVisible();
		await expect(page.getByRole('button', { name: 'Published', exact: true })).toBeInViewport({
			ratio: 1
		});
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByRole('menu')).toContainText('@owner.example');
		await expect(item(page, 'View website')).toHaveAttribute('href', 'https://mygarden.atmo.page/');
		await page.screenshot({ path: info.outputPath('account.png') });
		expect(log.calls).toEqual([]);
		await item(page, 'Analytics').click();
		await expect(page.getByRole('dialog')).toContainText('106');
		await page.keyboard.press('Escape');
		await expect(trigger).toBeFocused({ timeout: 2000 });
		await menu(page);
		await item(page, 'Account settings').click();
		await expect(page.getByRole('dialog')).toContainText(did);
		await button(page, 'Delete website').click();
		await expect(page.getByRole('dialog')).toContainText('5 older Blento records');
		await expect(button(page, 'Delete website')).toBeDisabled();
		await page.getByLabel('Type DELETE to confirm').fill('DELETE');
		await button(page, 'Cancel').click();
		expect(log.calls).toEqual(['editorViews', 'prepareSiteDeletion']);
		await menu(page);
		await item(page, 'Account settings').click();
		await button(page, 'Delete website').click();
		await expect(page.getByLabel('Type DELETE to confirm')).toHaveValue('');
		await page.getByLabel('Type DELETE to confirm').fill('DELETE');
		await page.screenshot({ path: info.outputPath('confirm.png') });
		log.rejectDelete = width === 320;
		await button(page, 'Delete website').click();
		if (log.rejectDelete) {
			await expect(page.getByRole('alert')).toContainText('Could not confirm');
			await expect(button(page, 'Delete website')).toBeDisabled();
		} else await expect(page.getByRole('dialog', { name: 'Website deleted' })).toBeVisible();
		expect(log.calls.filter((x) => x === 'deleteSite')).toHaveLength(1);
		expect(log.unexpected).toEqual([]);
	});

test('draft sign-out warns, keeps drafts, checks the session and recovers from logout failure', async ({
	page,
	baseURL
}) => {
	const log = await open(page, baseURL);
	await button(page, 'Site settings').click();
	await page.getByLabel('Site name', { exact: true }).fill('My garden');
	await page.keyboard.press('Escape');
	await menu(page);
	await item(page, 'Account settings').click();
	await button(page, 'Delete website').click();
	await expect(page.getByRole('dialog')).toContainText('Finish or undo');
	await page.keyboard.press('Escape');
	await menu(page);
	await item(page, 'Sign out').click();
	await expect(page.getByRole('dialog')).toContainText('unpublished');
	await button(page, 'Cancel').click();
	await menu(page);
	await item(page, 'Sign out').click();
	log.session = 'did:example:other';
	await button(page, 'Sign out').click();
	await expect(page.getByRole('alert')).toContainText('sign-in changed');
	expect(log.calls).toEqual([]);
	log.session = did;
	await button(page, 'Sign out').click();
	await expect(page.getByRole('alert')).toContainText('Could not sign out');
	log.logoutFailed = false;
	await button(page, 'Sign out').click();
	await expect(page.getByText('Home', { exact: true })).toBeVisible();
	await page.goto('/edit/try');
	await button(page, 'Site settings').click();
	await expect(page.getByLabel('Site name', { exact: true })).toHaveValue('My garden');
	expect(log.calls).toEqual(['logout', 'logout']);
	expect(log.unexpected).toEqual([]);
});

test('Domains: free rename, release and a separate custom verification and connection at 320px', async ({
	page,
	baseURL
}, info) => {
	await page.setViewportSize({ width: 320, height: 680 });
	const log = await open(page, baseURL);
	await domains(page);
	await expect(button(page, 'Add domain')).toBeVisible();
	await page.screenshot({ path: info.outputPath('domains.png') });
	await button(page, 'Change').click();
	await page.getByLabel('Page handle').fill('lilac');
	await button(page, 'Next').click();
	expect(log.free).toBe('mygarden');
	await button(page, 'Change address').click();
	await menu(page);
	await expect(item(page, 'View website')).toHaveAttribute('href', 'https://lilac.atmo.page');
	await page.keyboard.press('Escape');
	await domains(page);
	await button(page, 'Release').click();
	await expect(page.getByRole('dialog')).toContainText('30 days');
	await button(page, 'Release').click();
	await button(page, 'Undo').click();
	await menu(page);
	await expect(item(page, 'View website')).toHaveAttribute('href', /\/owner\.example$/);
	await page.keyboard.press('Escape');
	await button(page, 'Redo').click();
	await domains(page);
	await button(page, 'Add domain').click();
	await page.getByLabel('Domain name').fill('www.studio.example');
	await button(page, 'Verify and use in draft').click();
	await expect(page.getByRole('dialog')).toContainText('Publish your draft');
	await page.keyboard.press('Escape');
	await menu(page);
	await expect(item(page, 'View website')).toHaveAttribute('href', /\/owner\.example$/);
	await page.keyboard.press('Escape');
	log.published = 'www.studio.example'; // Simulate the published record on the next read.
	await domains(page);
	await button(page, 'Connect').click();
	await expect(page.getByRole('dialog')).toContainText('Connect www.studio.example now?');
	await button(page, 'Connect').click();
	await expect(page.getByRole('dialog')).toContainText('is connected');
	await page.keyboard.press('Escape');
	log.remaining = 'old.studio.example';
	await domains(page);
	await expect(page.getByRole('dialog')).toContainText(log.remaining);
	await button(page, 'Retry disconnect').click();
	await button(page, 'Disconnect').click();
	await expect(page.getByRole('dialog')).toContainText('Disconnect www.studio.example?');
	await button(page, 'Disconnect').click();
	await expect(page.getByRole('dialog')).toContainText('Disconnected.');
	expect(log.calls).toEqual(['verify', 'activate', 'cleanup', 'disconnect']);
	expect(log.unexpected).toEqual([]);
});

test('first visit: owner can sign out before setup and defer the address offer', async ({
	page,
	baseURL
}) => {
	await page.addInitScript(() => {
		const transaction = IDBDatabase.prototype.transaction;
		IDBDatabase.prototype.transaction = function (...args) {
			if (this.name === 'atmo-page-trial' && args[1] === 'readwrite')
				sessionStorage.setItem('trial-write', '1');
			return transaction.apply(this, args);
		};
	});
	const log = await open(page, baseURL, 'blank');
	await menu(page);
	await expect(item(page, 'View website')).toHaveCount(0);
	await expect(item(page, 'Sign out')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-atmo-site]')).toContainText('owner.example');
	await button(page, 'Start editing: Blank').click();
	await expect(button(page, 'Account menu')).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(log.free).toBe('');
	expect(await page.evaluate(() => sessionStorage.getItem('trial-write'))).toBeNull();
	expect(log.unexpected).toEqual([]);
});

for (const use of [true, false])
	test(`an owner can ${use ? 'import' : 'decline'} a local guest draft without replacing it`, async ({
		page,
		baseURL,
		context
	}) => {
		const guest = await context.newPage();
		await open(guest, baseURL, 'guest');
		await button(guest, 'Start editing: Blank').click();
		const name = guest.getByRole('textbox', { name: 'Site name' });
		await name.fill('Guest garden');
		await expect(guest.locator('[data-guest-draft=saved]')).toBeAttached();
		await open(page, baseURL, 'blank');
		await expect(page.locator('#switcher-layout')).toHaveCount(0);
		await button(page, use ? 'Use this draft' : 'Start fresh instead').click();
		if (!use) await button(page, 'Start editing: Blank').click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByRole('textbox', { name: 'Site name' })).toHaveValue(
			use ? 'Guest garden' : 'owner.example'
		);
		await guest.reload();
		await expect(name).toHaveValue('Guest garden');
	});

test('guest toolbar and settings have no account controls or domain requests', async ({
	page,
	baseURL
}) => {
	const log = await open(page, baseURL, 'guest');
	await button(page, 'Start editing: Blank').click();
	await button(page, 'Site settings').click();
	await expect(page.getByRole('dialog', { name: 'Site settings' })).toBeVisible();
	await expect(button(page, 'Domains')).toHaveCount(0);
	await expect(button(page, 'Account menu')).toHaveCount(0);
	expect(log.calls).toEqual([]);
	expect(log.unexpected).toEqual([]);
});
