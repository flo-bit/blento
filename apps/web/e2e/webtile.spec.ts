import { expect, test, type Page } from '@playwright/test';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const uri = `at://${did}/ing.dasl.masl/flicker`;
const url = `https://apps.atmo.tools/app/${did}/flicker`;
// Offline DASL fixture: real raw blob, manifest and record CIDs. Kit still checks the bytes.
const html = '<p>Flicker</p>';
const cid = 'bafyreigov5irjf562ggc4ankcqokwmldnc33fvivudjflldtkl3ufj6qhe';
const value = {
	$type: 'ing.dasl.masl',
	cid: 'bafyreiegniuxcjvxrcaga25ernx4kej3pkaifzqqt4irfrng5v753lgvz4',
	tile: {
		name: 'Flicker',
		resources: {
			'/': {
				src: {
					$type: 'blob',
					ref: { $link: 'bafkreih3ji42pmrosxenczllodiphcwqex2novq4mtdvwide4j7cnink5u' },
					mimeType: 'application/octet-stream',
					size: html.length
				},
				'content-type': 'text/html'
			}
		}
	},
	createdAt: '2026-12-01T12:00:00.000Z'
};
const app = { uri, cid, name: 'Flicker', author: { did, handle: 'ivy.example.org' } };
for (const phone of [false, true])
	test(`WebTile: ${phone ? 'List on phone' : 'Grid'} browses, tries and runs tiles by themselves`, async ({
		page,
		baseURL
	}) => {
		const requests: string[] = [];
		const origin = new URL(baseURL!).origin;
		await page.setViewportSize(phone ? { width: 320, height: 680 } : { width: 1240, height: 820 });
		await page.route(/^https?:/, (route) => {
			const request = route.request(),
				u = new URL(request.url());
			if (request.method() !== 'GET') return route.abort();
			if (u.origin === origin) return route.continue();
			requests.push(u.host + u.pathname);
			const headers = { 'access-control-allow-origin': '*' };
			if (u.host === 'apps.atmo.tools') {
				if (u.pathname.endsWith('.getApp'))
					return route.fulfill({
						headers,
						json: { app: phone ? { ...app, labels: ['!warn'] } : app }
					});
				return route.fulfill({
					headers,
					json: { apps: [{ ...app, covered: true, name: 'Covered' }, app] }
				});
			}
			if (u.host === 'plc.directory')
				return route.fulfill({
					headers,
					json: {
						id: did,
						service: [
							{
								id: '#atproto_pds',
								type: 'AtprotoPersonalDataServer',
								serviceEndpoint: 'https://pds.example.org'
							}
						]
					}
				});
			if (u.host === 'pds.example.org' && u.pathname.endsWith('.getRecord'))
				return route.fulfill({ headers, json: { uri, cid, value } });
			if (u.host === 'pds.example.org' && u.pathname.endsWith('.getBlob'))
				return route.fulfill({ headers, contentType: 'application/octet-stream', body: html });
			// Stop at the boundary of the external runtime: no live service or worker.
			if (u.host.endsWith('.webtil.es'))
				return route.fulfill({ headers, contentType: 'text/html', body: '<!doctype html>' });
			return route.abort();
		});
		await page.goto('/edit/try');
		await expect(button(page, 'Start editing')).toBeVisible({ timeout: 60000 });
		if (phone) await page.getByRole('button', { name: /^Links/ }).click();
		await button(page, 'Start editing').click();
		await button(page, 'Add a card').click();
		const search = page.getByLabel('Search, or paste a link');
		const tile = page.locator('[data-webtile]').last();
		if (phone) {
			await search.fill(url);
			await button(page, 'Add as WebTile').click();
		} else {
			await search.fill('WebTile');
			await page.getByRole('button', { name: /^WebTile/ }).click();
			// The gallery is there at once, without a search, and covered apps are left out.
			const entry = page.getByRole('button', { name: 'Try Flicker by @ivy.example.org' });
			await expect(entry).toBeVisible();
			await expect(page.getByText('Covered')).toHaveCount(0);
			expect(requests).toContain('apps.atmo.tools/xrpc/tools.atmo.apps.listTrending');
			await button(page, 'New').click();
			await expect.poll(() => requests).toContain('apps.atmo.tools/xrpc/tools.atmo.apps.listNew');
			await entry.click();
			// Tried before it is added: it runs in the dialog.
			await expect(page.getByRole('dialog').locator('iframe')).toHaveAttribute('title', 'Flicker');
			await button(page, 'Add WebTile').click();
			await expect(page.getByRole('dialog')).toHaveCount(0);
		}
		await expect(page.locator('[data-guest-draft="saved"]')).toBeAttached();
		await page.reload();
		await expect(tile).toBeVisible({ timeout: 60000 });
		await expect(tile).not.toContainText('Runs in Preview');
		if (phone) {
			// A labelled app is never fetched from its author's servers.
			await expect(tile).toContainText('not available');
			await expect(tile.locator('iframe')).toHaveCount(0);
			expect(requests).toContain('apps.atmo.tools/xrpc/tools.atmo.apps.getApp');
			expect(requests.some((path) => path.startsWith('plc.directory'))).toBe(false);
			await button(page, 'Preview').click();
			await expect(tile.getByRole('link')).toHaveAttribute('href', url);
			return;
		}
		// It starts by itself in the editor, with no Play: the store is asked once per page view.
		await expect(tile.locator('iframe')).toHaveAttribute('title', 'Flicker');
		await expect.poll(() => requests.some((path) => path.startsWith('load.webtil.es/'))).toBe(true);
		await expect.poll(() => requests.some((path) => path.endsWith('.getBlob'))).toBe(true);
		const asked = () => requests.filter((path) => path.includes('getApp')).length;
		const before = asked();
		await button(page, 'Preview').click();
		await expect(tile.locator('iframe')).toHaveAttribute('title', 'Flicker');
		expect(asked()).toBe(before);
		// An explicit Stop holds, also across Edit and Preview.
		await tile.hover();
		await button(page, 'Stop WebTile').click();
		await expect(tile.locator('iframe')).toHaveCount(0);
		await expect(tile.getByRole('link')).toHaveAttribute('href', url);
		await button(page, 'Edit').click();
		await expect(tile).toHaveAttribute('data-webtile', 'stopped');
		await button(page, 'Preview').click();
		await expect(tile).toHaveAttribute('data-webtile', 'stopped');
		await button(page, 'Start').click();
		await expect(tile.locator('iframe')).toHaveAttribute('title', 'Flicker');
		await button(page, 'Edit').click();
		const card = page.locator('[data-node]').filter({ has: tile });
		await card.click();
		await card.locator('[data-settings-button]').click();
		await page.getByLabel('Find a WebTile').fill(uri + '-two');
		await button(page, 'Replace WebTile').click();
		await expect(tile).not.toContainText('Flicker');
		await button(page, 'Undo').click();
		await expect(tile.locator('iframe')).toHaveAttribute('title', 'Flicker');
	});
