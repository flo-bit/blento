import { test, expect } from '@playwright/test';

test.skip(!!process.env.E2E_PDS, 'Local fictional owner only');

test('reuse is local, one-time and account-scoped; fresh resumes without importing', async ({
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	if (new URL(origin).hostname !== '127.0.0.1') throw Error('Local Vite only');
	const writes: string[] = [];
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.routeWebSocket(/.*/, () => {});
	await page.route(/^https?:/, async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (url.origin !== origin || url.pathname === '/api/csp-report') return route.abort();
		if (url.pathname === '/src/routes/edit/try/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/BlentoOwner.svelte'`
			});
		if (url.pathname === '/src/lib/page-editor/import.remote.ts')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {reuseBlento} from '/e2e/fixtures/BlentoImport.ts'`
			});
		if (url.pathname === '/api/subdomain' && request.method() === 'GET')
			return route.fulfill({ json: {} });
		if (url.pathname === '/api/session' && request.method() === 'GET')
			return route.fulfill({
				json: { did: `did:example:${new URL(page.url()).searchParams.get('owner') || 'alice'}` }
			});
		if (request.method() !== 'GET') {
			if (!/\/(previewPage|editorViews|listRecords)$/.test(url.pathname)) writes.push(url.pathname);
			return route.abort();
		}
		return route.continue();
	});
	const reuse = page.getByRole('button', { name: 'Reuse my Blento' });
	const hello = page.getByText('Hello did:example:alice', { exact: true });
	await page.goto('/edit/try?owner=alice');
	await expect(reuse).toBeVisible({ timeout: 90000 });
	if (process.env.E2E_SHOTS)
		await page.screenshot({ path: `${process.env.E2E_SHOTS}/blento-choice.png` });
	await reuse.click();
	await expect(hello).toBeVisible();
	await page.reload();
	await expect(hello).toBeVisible();
	if (process.env.E2E_SHOTS)
		await page.screenshot({ path: `${process.env.E2E_SHOTS}/blento-reused.png` });
	// Start fresh uses the shared picker, not the guest editor. The owner draft must
	// restore before the picker or the migration choice can appear again.
	const guestModule = '/src/lib/page-editor/guest.ts';
	await page.goto('/edit/try?owner=carol');
	await page.getByRole('button', { name: 'Start fresh' }).click();
	await expect(page.locator('[data-atmo-site=stored]')).toContainText('carol.example');
	await page.getByRole('button', { name: 'Make it yours: edit Blank' }).click();
	const name = page.getByRole('textbox', { name: 'Site name' });
	await expect(name).toHaveValue('carol.example');
	await expect(page.locator('[data-section]')).toHaveCount(0);
	await expect
		.poll(() =>
			page.evaluate(async (path) => {
				const { startingPoint } = await import(path);
				return (await startingPoint('did:example:carol')).existing;
			}, '/src/lib/page-editor/drafts.ts')
		)
		.toBe(true);
	await page.reload();
	await expect(name).toHaveValue('carol.example');
	await expect(reuse).toHaveCount(0);
	await expect(page.locator('[data-atmo-first-page]')).toHaveCount(0);
	expect(await page.evaluate(async (path) => (await import(path)).hasTrial(), guestModule)).toBe(
		false
	);
	// A guest draft is independent of the owner snapshots. Seed a real local Kit draft.
	await page.evaluate(async (path) => {
		const { newGuest, trialWriter } = await import(path);
		const doc = newGuest();
		const fixture = '/e2e/fixtures/BlentoImport.ts';
		const { sample } = await import(fixture);
		doc.pages[0].value.preset = 'bento';
		doc.pages[0].value.sections = sample(doc.did, 'Guest words').doc.pages[0].value.sections;
		if (!(await trialWriter().write(doc))) throw new Error('Guest draft not saved');
	}, guestModule);
	await page.goto('/edit/try?owner=bob&broken');
	await expect(page.getByText('Choose Start fresh to review your browser draft.')).toBeVisible();
	await expect(hello).toHaveCount(0);
	await reuse.click();
	await expect(page.getByRole('alert')).toHaveText('Missing media');
	await page.reload();
	await page.getByRole('button', { name: 'Start fresh' }).click();
	await expect(page.locator('[data-page-editor][data-ready]')).toBeAttached();
	await page.reload();
	await expect(page.locator('[data-page-editor][data-ready]')).toBeAttached();
	await expect(reuse).toHaveCount(0);
	await expect(hello).toHaveCount(0);
	await page.getByRole('button', { name: 'Use this draft' }).click();
	await expect(page.getByText('Guest words', { exact: true })).toBeVisible();
	await page.reload();
	await expect(page.getByText('Guest words', { exact: true })).toBeVisible();
	expect(
		await page.evaluate(async (path) => !!(await (await import(path)).readTrial()), guestModule)
	).toBe(true);
	await page.goto('/edit/try?owner=alice&removed');
	await expect(hello).toBeVisible();
	expect(await page.evaluate(() => sessionStorage.getItem('imports'))).toBe('2');
	await expect(page.getByText('Guest words', { exact: true })).toHaveCount(0);
	expect(writes).toEqual([]);
	expect(errors).toEqual([]);
});
