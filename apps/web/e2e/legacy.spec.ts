import { test, expect } from './fixtures';
import { putRecord, records, signIn } from './network';

test('a native publication takes precedence over a local Blento copy', async ({ page, person }) => {
	await signIn(page, person);
	await expect(page.getByText('Original browser text')).toBeVisible();
	const original = await records(person, 'app.blento.card');
	await putRecord(person, 'page.atmo.page', '3lnoticenotic', {
		site: `at://${person.did}/page.atmo.site/self`,
		path: '/',
		preset: 'bento',
		sections: [
			{
				id: 'text',
				kind: 'leaf',
				content: { $type: 'page.atmo.content#text', text: 'Native site' }
			}
		]
	});
	await putRecord(person, 'page.atmo.site', 'self', {
		home: `at://${person.did}/page.atmo.page/3lnoticenotic`
	});
	await page.reload();
	await expect(page.locator('[data-page-editor][data-ready]')).toBeAttached();
	await expect(page.getByText('Original browser text')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Reuse my Blento' })).toHaveCount(0);
	expect(await records(person, 'app.blento.card')).toEqual(original);
});
