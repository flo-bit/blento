import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

test('Feed previews local Bluesky samples only for the owner query', async ({
	context,
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	const external: string[] = [];
	await context.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (/umami/i.test(url.href)) return route.abort();
		if (url.origin !== origin) external.push(url.origin);
		return url.origin === origin && request.method() === 'GET' ? route.continue() : route.abort();
	});
	await page.goto('/home-preview?layout=feed&colors=Riviera', { waitUntil: 'networkidle' });
	const links = page.locator('a[href^="https://bsky.app/profile/flo-bit.dev/post/"]');
	const samples = async (count: number) => {
		await expect(links).toHaveCount(count);
		await expect(page.getByText('@flo-bit.dev', { exact: true })).toHaveCount(count);
		if (count) {
			await expect(links.first()).toHaveAttribute(
				'href',
				'https://bsky.app/profile/flo-bit.dev/post/3n3wd62cnrcwp'
			);
			await links.first().click({ trial: true });
			const label = await page
				.locator('#preview-stream > .flex-col')
				.evaluate((stream) => getComputedStyle(stream, '::before').content);
			expect(label).toContain('Bluesky · Sample posts');
			await expect(page.getByText('https://atmo.social', { exact: true })).toHaveAttribute(
				'href',
				/https:\/\/atmo\.social\/?$/
			);
		}
	};
	await samples(3);
	await page.getByRole('button', { name: /Edit a copy of/ }).click();
	const edit = page.getByRole('button', { name: /Bluesky posts.*Edit feed/ });
	const preview = page.getByRole('button', { name: 'Preview', exact: true });
	const account = page.getByLabel('Bluesky account 1');
	const save = page.getByRole('button', { name: 'Save changes' });
	await expect(page.locator('main[data-content-only]')).toBeVisible();
	await samples(0);
	await edit.click();
	await expect(account).toHaveValue('own');
	await page.getByLabel('Limit for source 1').selectOption('2');
	await save.click();
	await preview.click();
	await samples(2);
	await page.reload();
	await edit.waitFor();
	await preview.click();
	await samples(2);
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await edit.click();
	await account.selectOption('other');
	await page.getByLabel('Account DID 1').fill('did:web:example.org');
	await save.click();
	await preview.click();
	await expect(page.locator('[data-preview]')).toBeVisible();
	await samples(0);
	await page.reload();
	await edit.click();
	await expect(account).toHaveValue('other');
	await expect(page.getByLabel('Account DID 1')).toHaveValue('did:web:example.org');
	expect(external).toEqual([]);
});
