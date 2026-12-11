import { test, expect } from './fixtures';
import { putRecord, records, signIn } from './network';

test('the legacy editor says so on a site already stored as page.atmo', async ({
	page,
	person
}) => {
	await signIn(page, person);
	await expect(page.locator('[data-page-editor]')).toHaveCount(0);
	await expect(page.locator('[data-stored-atmo-site]')).toHaveCount(0);
	// A site record (written by the new editor at some point, then the account left the list).
	await putRecord(person, 'page.atmo.page', '3lnoticenotic', {
		site: `at://${person.did}/page.atmo.site/self`,
		path: '/',
		preset: 'bento',
		sections: []
	});
	await putRecord(person, 'page.atmo.site', 'self', {
		home: `at://${person.did}/page.atmo.page/3lnoticenotic`
	});
	await page.reload();
	await expect(page.locator('[data-stored-atmo-site]')).toBeVisible();
	await expect(page.locator('[data-stored-atmo-site]')).toContainText('new format');
});

test('an account that is not on the allowlist keeps the legacy editor and legacy saves', async ({
	page,
	person
}) => {
	await signIn(page, person);
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
	await expect(page.locator('[data-page-editor]')).toHaveCount(0);
	await page
		.locator('[contenteditable=true]')
		.filter({ hasText: 'Original browser text' })
		.fill('Legacy save');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Saved', exact: true })).toBeVisible();
	expect(await records(person, 'page.atmo.site')).toEqual([]);
	expect(await records(person, 'page.atmo.page')).toEqual([]);
	await expect
		.poll(async () => JSON.stringify(await records(person, 'app.blento.card')))
		.toContain('Legacy save');
});
