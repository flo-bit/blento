import { readFileSync } from 'node:fs';
import { test, expect, type Page, type Route } from '@playwright/test';

test.skip(!!process.env.E2E_PDS, 'The fictional owner belongs to the offline guest suite only.');

// Settings > Sharing for a fictional owner. The preview command answers with cards drawn from
// the local fixtures (`src/lib/og/fixtures.ts`); nothing leaves this browser.
const did = 'did:example:owner';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const card = (name: string) =>
	`data:image/jpeg;base64,${readFileSync(new URL(`../src/lib/og/fixtures/${name}.jpg`, import.meta.url)).toString('base64')}`;

function remote(result: unknown) {
	// SvelteKit's remote envelope, with devalue references for a small object graph.
	const values: unknown[] = [];
	const add = (value: unknown): number => {
		const index = values.length;
		values.push(null);
		if (Array.isArray(value)) values[index] = value.map(add);
		else if (value && typeof value === 'object')
			values[index] = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, add(v)]));
		else values[index] = value;
		return index;
	};
	add({ _: result });
	return { type: 'result', data: JSON.stringify(values) };
}

test('first review times out even behind Settings and ignores late previews without disabling Publish', async ({
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	const held: Route[] = [];
	const reply = (route: Route) =>
		route.fulfill({
			json: remote({ auto: 'profile', images: [{ layout: 'profile', src: card('bento-profile') }] })
		});
	await page.routeWebSocket(/.*/, () => {});
	await page.route(/^https?:/, async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (url.origin !== origin) return route.abort();
		if (url.pathname === '/src/routes/edit/try/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/OwnerEditor.svelte'`
			});
		if (url.pathname === '/api/session') return route.fulfill({ json: { did } });
		if (url.pathname === '/api/subdomain') return route.fulfill({ json: {} });
		if (url.pathname.endsWith('/previewShareCards')) {
			held.push(route);
			return;
		}
		if (request.method() !== 'GET') return route.abort();
		return route.continue();
	});
	await page.goto('/edit/try?blank');
	await button(page, 'Start editing: Blank').click({ timeout: 45000 });
	await page.getByRole('textbox', { name: 'Site name' }).fill('Night garden');
	await page.clock.install();
	await button(page, 'Site settings').click();
	await expect.poll(() => held.length).toBe(1);
	await button(page, 'Close dialog').click();
	await button(page, 'Publish').click();
	const dialog = page.getByRole('dialog', { name: 'Ready to publish?' });
	const publish = dialog.getByRole('button', { name: 'Publish', exact: true });
	await expect(dialog).toContainText('Drawing preview');
	await expect(publish).toBeEnabled();
	expect(held).toHaveLength(1);
	await page.clock.fastForward(12500);
	await expect(dialog).toContainText('Night garden');
	await expect(publish).toBeEnabled();
	await Promise.all(held.splice(0).map(reply));
	await button(page, 'Back to editing').click();
	await button(page, 'Publish').click();
	await expect.poll(() => held.length).toBe(1);
	await page.clock.fastForward(12500);
	await expect(dialog).toContainText('Night garden');
	await reply(held.shift()!);
	await page.waitForLoadState('networkidle');
	await expect(dialog.getByAltText('Link preview')).toHaveCount(0);
	await expect(dialog).toContainText('Night garden');
	await expect(publish).toBeEnabled();
	await button(page, 'Back to editing').click();
	await button(page, 'Publish').click();
	await expect.poll(() => held.length).toBe(1);
	await reply(held.shift()!);
	await expect(dialog.getByAltText('Link preview')).toHaveJSProperty('naturalWidth', 1200);
});

for (const width of [1280, 320])
	test(`share card picker at ${width}px`, async ({ page, baseURL }) => {
		const origin = new URL(baseURL!).origin;
		const calls: string[] = [];
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await page.setViewportSize({ width, height: 780 });
		await page.emulateMedia({
			colorScheme: width === 320 ? 'dark' : 'light',
			reducedMotion: 'reduce'
		});
		await page.routeWebSocket(/.*/, () => {});
		await page.route(/^https?:/, async (route) => {
			const url = new URL(route.request().url());
			if (url.origin !== origin) return route.abort();
			if (url.pathname === '/src/routes/edit/try/+page.svelte')
				return route.fulfill({
					contentType: 'text/javascript',
					body: `export {default} from '/e2e/fixtures/OwnerEditor.svelte'`
				});
			if (url.pathname === '/api/session') return route.fulfill({ json: { did } });
			if (url.pathname.startsWith('/_app/remote/')) {
				const call = url.pathname.split('/').pop()!;
				calls.push(call);
				if (call.endsWith('previewShareCards'))
					return route.fulfill({
						json: remote({
							auto: 'bento',
							images: ['profile', 'bento', 'gallery', 'editorial'].map((layout) => ({
								layout,
								src: card(`bento-${layout}`)
							}))
						})
					});
				return route.continue();
			}
			if (route.request().method() !== 'GET') return route.abort();
			return route.continue();
		});
		await page.goto('/edit/try');
		await expect(page.locator('[data-page-editor=v3][data-ready]')).toBeAttached({
			timeout: 45000
		});
		await button(page, 'Site settings').click();
		const panel = page.getByRole('dialog', { name: 'Site settings' });
		const preview = panel.getByAltText('Link preview');
		await expect(preview).toHaveJSProperty('naturalWidth', 1200);
		const options = panel.getByRole('radiogroup', { name: 'Link preview layout' });
		await expect(options.getByRole('radio')).toHaveCount(5);
		await expect(options.getByRole('radio', { name: 'Auto · Bento' })).toHaveAttribute(
			'aria-checked',
			'true'
		);
		const auto = await preview.getAttribute('src');
		await options.getByRole('radio', { name: 'Editorial' }).click();
		await expect(options.getByRole('radio', { name: 'Editorial' })).toHaveAttribute(
			'aria-checked',
			'true'
		);
		await expect(preview).not.toHaveAttribute('src', auto!);
		// Picking a layout draws nothing again: all of them came with the first answer.
		expect(calls.filter((c) => c.endsWith('previewShareCards'))).toHaveLength(1);
		expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
		await page.screenshot({ path: test.info().outputPath(`share-cards-${width}.png`) });
		await options.getByRole('radio', { name: 'Auto · Bento' }).click();
		await expect(preview).toHaveAttribute('src', auto!);
		expect(errors).toEqual([]);
	});
