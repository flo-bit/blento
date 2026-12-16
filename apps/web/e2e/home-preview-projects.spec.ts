import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: true });
test.beforeEach(async ({ context, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await context.route('**/*', (route) => {
		const request = route.request();
		return new URL(request.url()).origin === origin &&
			!request.url().includes('umami') &&
			request.method() === 'GET'
			? route.continue()
			: route.abort();
	});
});

const index = '/home-preview?layout=carousel&theme=Wobbly&colors=Riviera';
const studies = [
	['Toucan', 'toucan', 'proofs'],
	['Against the tide', 'shoal', 'current'],
	['Fold line', 'beetle', 'wings']
] as const;

test('Projects links each print to its own page, with keyboard focus and browser history', async ({
	page
}) => {
	await page.goto(index, { waitUntil: 'networkidle' });
	const menu = page.getByRole('navigation', { name: 'Pages' });
	const active = menu.locator('[aria-current="page"]');
	await expect(menu.getByRole('link')).toHaveText(['Projects', ...studies.map(([title]) => title)]);
	await expect(active).toHaveText('Projects');
	const covers = page.locator('.media a');
	await expect(covers).toHaveText(studies.map(([title]) => title));
	for (const [title, slug, rail] of studies) {
		const cover = covers.filter({ hasText: title });
		await expect(cover).toHaveAttribute('href', `${index}&project=${slug}`);
		await cover.press('Enter');
		await expect(active).toHaveText(title);
		await expect(active).toBeFocused();
		await expect(page.locator(`#preview-${rail}`)).toBeVisible();
		await expect(covers).toHaveCount(0);
		await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
		await page.goBack();
		await expect(active).toHaveText('Projects');
		await expect(cover).toBeFocused();
		await expect(cover).toBeInViewport();
	}
	await page.goForward();
	await expect(active).toHaveText('Fold line');
	await page.reload();
	await expect(active).toHaveText('Fold line');
	await menu.getByText('Projects').click();
	await expect(page).toHaveURL(index);
});

test('phone: a mixed color follows the visitor between projects; leaving Projects clears the page', async ({
	page
}) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto(`${index}&project=unknown`, { waitUntil: 'networkidle' });
	const menu = page.getByRole('navigation', { name: 'Pages' });
	await expect(menu.locator('[aria-current]')).toHaveText('Projects');
	await page.getByRole('button', { name: /Colors: Riviera/ }).tap();
	await page.locator('[data-role="accent"][tabindex="0"]').tap();
	const apply = page.locator('[data-role="apply"][tabindex="0"]');
	await apply.press('ArrowRight');
	await apply.press('ArrowRight');
	await apply.press('Enter');
	await expect(apply).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Colors: Mix' })).toHaveAttribute(
		'aria-expanded',
		'false'
	);
	const color = () =>
		page
			.locator('[data-layout-preview]')
			.evaluate((el) => getComputedStyle(el).getPropertyValue('--design-accent'));
	const mixed = await color();
	expect(mixed).toBeTruthy();
	await page.locator('.media a').first().tap();
	await expect(menu.locator('[aria-current]')).toHaveText('Toucan');
	await menu.getByText('Against the tide').tap();
	await expect(menu.locator('[aria-current]')).toHaveText('Against the tide');
	await page.goBack();
	await expect(menu.locator('[aria-current]')).toHaveText('Toucan');
	await expect(page.getByRole('button', { name: 'Colors: Mix' })).toBeVisible();
	expect(await color()).toBe(mixed);
	await page.getByRole('button', { name: 'Layout: Projects' }).tap();
	await page.getByRole('button', { name: 'Projects', exact: true }).press('ArrowRight');
	await expect(page.locator('[data-layout-preview="essay"]')).toBeVisible();
	await expect(page).not.toHaveURL(/project=/);
});
