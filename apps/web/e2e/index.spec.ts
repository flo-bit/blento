/**
 * The published site from the index (docs/phase-2.md, PR 4): a save in the editor brings the new
 * `page.atmo` records into the index at once (`contrail.notify`), and the public page is read
 * from there, not from the PDS.
 *
 * Needs the app database: `E2E_INDEX=1` (docs/Testing.md). Skipped otherwise.
 */
import { test, expect } from './fixtures';
import { atmoPerson, clearRecords, getRecord, putRecord, signIn } from './network';

test.skip(process.env.E2E_INDEX !== '1', 'needs the index database (E2E_INDEX=1)');

const LEGACY = ['app.blento.card', 'app.blento.page', 'app.blento.section'];
const ATMO = ['page.atmo.site', 'page.atmo.page'];

test('a save shows on the published site at once, read from the index', async ({ page }) => {
	const person = await atmoPerson();
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await putRecord(person, 'app.blento.page', 'blento.self', { name: 'Index test' });
	await putRecord(person, 'app.blento.card', 'index-text', {
		cardType: 'text',
		cardData: { text: 'Before the save' },
		page: 'blento.self',
		version: 2,
		...{ x: 0, y: 0, w: 4, h: 2, mobileX: 0, mobileY: 0, mobileW: 8, mobileH: 2 }
	});
	await signIn(page, person);
	// The index database outlives a run: let it read this account's records again.
	const refresh = await page.request.get(`/${person.handle}/refresh`);
	expect(refresh.ok()).toBe(true);

	const view = await page.context().newPage();
	const published = async (text: string, kind: 'converted' | 'stored') => {
		await view.goto(`/p/${person.handle}`);
		await expect(view.locator('[data-atmo-site]')).toHaveAttribute('data-atmo-site', kind);
		await expect(view.getByText(text, { exact: true })).toBeVisible();
	};
	await published('Before the save', 'converted');

	await page.bringToFront();
	await page.locator('[contenteditable=true]').filter({ hasText: 'Before the save' }).fill('First');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Saved', exact: true })).toBeVisible({
		timeout: 30_000
	});
	await page.keyboard.press('Escape');
	// Right after the save: the site record and the page are in the index.
	const listed = await page.request.get(
		`/xrpc/app.blento.atmoSite.listRecords?actor=${person.did}&sort=updatedAt`
	);
	expect((await listed.json()).records.map((record: { uri: string }) => record.uri)).toEqual([
		`at://${person.did}/page.atmo.site/self`
	]);
	await published('First', 'stored');

	// A second save writes only the page; it shows at once too.
	await page.locator('[contenteditable=true]').filter({ hasText: 'First' }).fill('Second');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Saved', exact: true })).toBeVisible({
		timeout: 30_000
	});
	await page.keyboard.press('Escape');
	await published('Second', 'stored');

	// The page is read from the index, not the PDS: a change written to the PDS behind the app's
	// back (no notify) does not show until the index learns of it.
	const site = (await getRecord(person, 'page.atmo.site', 'self'))!;
	const rkey = String(site.value.home).split('/').pop()!;
	const home = (await getRecord(person, 'page.atmo.page', rkey))!;
	await putRecord(person, 'page.atmo.page', rkey, {
		...home.value,
		sections: JSON.parse(JSON.stringify(home.value.sections).replace('Second', 'Behind the back'))
	});
	await published('Second', 'stored');
	await expect(view.getByText('Behind the back', { exact: true })).toHaveCount(0);
	await view.close();
});
