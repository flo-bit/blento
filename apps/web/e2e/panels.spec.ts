/**
 * The panels beside the page in the page.atmo editor (pages, look, card settings) take turns:
 * opening one closes the other, focus moves into the one that opened, and Escape closes it. On a
 * wide screen and on a phone. Nothing is saved.
 *
 * The account (`atmomultipage` in snowglobe.yml) is on the allowlist; its records are replaced.
 * E2E_SHOTS=<dir>: screenshots of each step, for a report.
 */
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { BLENTO, PDS, clearRecords, putRecord, signIn, type Person } from './network';

const ATMO = ['page.atmo.site', 'page.atmo.page'];

async function person(): Promise<Person> {
	const handle = process.env.E2E_MULTIPAGE_HANDLE;
	const password = process.env.E2E_MULTIPAGE_PASSWORD;
	if (!handle || !password) throw new Error('E2E_MULTIPAGE_* missing. Run pnpm test:e2e.');
	const response = await fetch(
		new URL('/xrpc/com.atproto.server.createSession', process.env.E2E_PDS!),
		{
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ identifier: handle, password }),
			signal: AbortSignal.timeout(15_000)
		}
	);
	if (!response.ok) throw new Error(`createSession: ${response.status}`);
	const { did, accessJwt } = (await response.json()) as { did: string; accessJwt: string };
	return { did, handle, password, token: accessJwt };
}

const cell = (x: number) => ({
	$type: 'page.atmo.placement#gridCell',
	default: { x: (x % 4) * 2, y: 0, width: 4, height: 4 },
	wide: { x, y: 0, width: 2, height: 2 }
});

/** A site of two pages, the home page with two text cards. */
async function seed(owner: Person) {
	const site = `at://${owner.did}/page.atmo.site/self`;
	const grid = (children: object[]) => ({
		id: 'grid',
		kind: 'container',
		preset: 'grid',
		layout: {
			$type: 'page.atmo.layout#grid',
			default: { columns: 8 },
			wide: { columns: 8 },
			rows: 'square'
		},
		children
	});
	const text = (id: string, value: string, x: number) => ({
		id,
		kind: 'leaf',
		content: { $type: 'page.atmo.content#text', text: value, format: 'markdown' },
		placement: cell(x)
	});
	await putRecord(owner, 'page.atmo.page', '3lpanelshome2', {
		site,
		path: '/',
		preset: 'bento',
		sections: [grid([text('first', 'First card', 0), text('second', 'Second card', 2)])]
	});
	await putRecord(owner, 'page.atmo.page', '3lpanelsabout', {
		site,
		path: '/about',
		title: 'About',
		preset: 'bento',
		sections: [grid([])]
	});
	await putRecord(owner, 'page.atmo.site', 'self', {
		home: `at://${owner.did}/page.atmo.page/3lpanelshome2`,
		name: 'Panels',
		navigation: [
			{ label: 'Home', uri: `at://${owner.did}/page.atmo.page/3lpanelshome2` },
			{ label: 'About', uri: `at://${owner.did}/page.atmo.page/3lpanelsabout` }
		]
	});
}

async function shot(page: Page, name: string) {
	const dir = process.env.E2E_SHOTS;
	if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

/** Only this panel is open: on screen, and the others out of view or gone. */
async function only(page: Page, open: Locator | null, all: Locator[]) {
	for (const panel of all) {
		if (panel === open) await expect(panel).toBeInViewport();
		else await expect(panel).not.toBeInViewport();
	}
}

async function opened(page: Page) {
	await expect(page.locator('[data-atmo-editor][data-ready]')).toBeVisible({ timeout: 120_000 });
	await expect(page.locator('#first').getByRole('button', { name: 'Select card' })).toBeAttached();
}

for (const phone of [false, true]) {
	test(`the panels beside the page take turns${phone ? ' (phone)' : ''}`, async ({ browser }) => {
		test.setTimeout(300_000);
		const owner = await person();
		await clearRecords(owner, ATMO);
		await seed(owner);
		const context = await browser.newContext(
			phone
				? {
						viewport: { width: 390, height: 844 },
						isMobile: true,
						hasTouch: true,
						deviceScaleFactor: 2,
						ignoreHTTPSErrors: true
					}
				: { viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true }
		);
		// As the page fixture: no writes leave the test network, and no uncaught errors.
		await context.route('**/*', (route) => {
			const request = route.request();
			const origin = new URL(request.url()).origin;
			if (
				!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
				origin !== BLENTO &&
				origin !== PDS
			) {
				return route.abort('blockedbyclient');
			}
			return route.continue();
		});
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await signIn(page, owner);
		await opened(page);
		const suffix = phone ? '-phone' : '';

		const look = page.getByRole('complementary', { name: 'Look' });
		const pages = page.getByRole('complementary', { name: 'Pages' });
		const card = page.getByRole('complementary', { name: 'Card settings' });
		const all = [look, pages, card];
		const lookButton = page.getByRole('button', { name: 'Look', exact: true });
		const pagesButton = page.getByRole('button', { name: 'Pages', exact: true });
		const openCard = async () => {
			await page.locator('#first').getByRole('button', { name: 'Select card' }).click();
			// A phone shows the selection bar first.
			if (phone)
				await page
					.getByRole('toolbar', { name: 'Selected card' })
					.getByRole('button', { name: 'Card settings' })
					.click();
			await expect(card).toBeInViewport();
		};

		// Look → pages → look. A click before the editor has hydrated does nothing: repeated.
		await expect(async () => {
			if (!(await look.isVisible()) || !(await look.evaluate((e) => !e.inert))) {
				await lookButton.click();
			}
			await expect(look).toBeInViewport({ timeout: 1000 });
		}).toPass({ timeout: 90_000 });
		await only(page, look, all);
		await expect(look.getByRole('heading', { name: 'Look' })).toBeFocused();
		await shot(page, `1-look${suffix}`);
		await pagesButton.click();
		await only(page, pages, all);
		await expect(pages.getByRole('heading', { name: 'Pages' })).toBeFocused();
		await shot(page, `2-look-then-pages${suffix}`);
		await lookButton.click();
		await only(page, look, all);

		// Card settings → look, card settings → pages, pages → card settings.
		await page.keyboard.press('Escape');
		await only(page, null, all);
		await openCard();
		await only(page, card, all);
		await lookButton.click();
		await only(page, look, all);
		await shot(page, `3-card-then-look${suffix}`);
		await page.keyboard.press('Escape');
		await openCard();
		await pagesButton.click();
		await only(page, pages, all);
		await shot(page, `4-card-then-pages${suffix}`);
		// On a phone the pages cover the page: closed first.
		if (phone) await page.keyboard.press('Escape');
		await openCard();
		await only(page, card, all);

		// Escape closes whichever is open; focus goes back to what opened it.
		await page.keyboard.press('Escape');
		await only(page, null, all);
		await lookButton.click();
		await page.keyboard.press('Escape');
		await only(page, null, all);
		await expect(lookButton).toBeFocused();
		await pagesButton.click();
		await expect(pages).toBeInViewport();
		await page.keyboard.press('Escape');
		await only(page, null, all);
		await expect(pagesButton).toBeFocused();

		// The settings above a panel: its Escape closes the settings only.
		await lookButton.click();
		await page.getByRole('button', { name: 'Open settings' }).click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(look).toBeInViewport();
		expect(errors).toEqual([]);
		await context.close();
	});
}
