import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function add(page: Page, name: string) {
	await button(page, 'Add').click();
	await button(page, 'Sections').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('searchbox', { name: 'Search sections' }).fill(name);
	await dialog.getByRole('button', { name, exact: true }).click();
}

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	await page.goto('/edit/try');
	await page.getByRole('button', { name: /^Sections/ }).click({ timeout: 60000 });
	await button(page, 'Start editing').click();
});

test.describe('narrow entries', () => {
	test.use({
		viewport: { width: 320, height: 780 },
		colorScheme: 'dark',
		hasTouch: true,
		isMobile: true,
		reducedMotion: 'reduce'
	});
	for (const [kind, label, field] of [
		['Accordion', 'question', 'Question'],
		['Timeline', 'milestone', 'Date']
	]) {
		test(`${kind} inline tools stay put and a blank row can be dismissed`, async ({
			page
		}, info) => {
			await add(page, kind);
			const block = page.locator(`[data-story=${kind.toLowerCase()}]`);
			const remove = button(page, `Remove ${label}`);
			await expect(remove).toBeVisible();
			await remove.tap();
			await expect(remove).toHaveCount(0);
			await button(page, `Add ${label}`).tap();
			const input = block.getByRole('textbox', { name: field, exact: true });
			await input.focus();
			const height = await block.evaluate((el) => el.clientHeight);
			await input.fill(kind === 'Timeline' ? '2019' : 'Why?');
			expect(await block.evaluate((el) => el.clientHeight)).toBe(height);
			if (kind === 'Timeline') {
				const date = block.getByLabel('Calendar date');
				await expect(date).toHaveValue('');
				await input.fill('Spring 2019');
				await button(page, 'Choose date').press('Enter');
				await page.keyboard.press('Escape');
				await expect(input).toHaveValue('Spring 2019');
				await date.fill('2024-02-29');
				await expect(input).toHaveValue('2024-02-29');
			}
			await button(page, `Add ${label}`).tap();
			await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
			await block.screenshot({ path: info.outputPath(`${kind}.png`) });
			expect(await block.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
			const handles = button(page, `Move ${label}`);
			const [a, b] = await Promise.all([
				handles.first().boundingBox(),
				handles.last().boundingBox()
			]);
			const touch = await page.context().newCDPSession(page);
			await touch.send('Input.dispatchTouchEvent', {
				type: 'touchStart',
				touchPoints: [{ x: b!.x + 16, y: b!.y + 16 }]
			});
			await touch.send('Input.dispatchTouchEvent', {
				type: 'touchMove',
				touchPoints: [{ x: a!.x + 16, y: a!.y + 6 }]
			});
			await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			await expect(input.last()).toHaveValue(kind === 'Timeline' ? '2024-02-29' : 'Why?');
			await remove.first().tap();
			await remove.tap();
			await expect(remove).toHaveCount(0);
			await button(page, 'Undo').tap();
			await expect(input).toHaveValue(kind === 'Timeline' ? '2024-02-29' : 'Why?');
		});
	}
});

test('Now entries move as a unit by pointer and keyboard', async ({ page }, info) => {
	await add(page, 'Now');
	await button(page, '+ Reading').click();
	await page.getByLabel('Update', { exact: true }).fill('First');
	await button(page, '+ Update').click();
	const entries = page.locator('[data-community=now]');
	await entries.getByLabel('Update', { exact: true }).last().fill('Second');
	await entries.screenshot({ path: info.outputPath('now.png') });
	const handles = button(page, 'Move entry');
	await handles.first().dragTo(handles.last(), { targetPosition: { x: 16, y: 30 } });
	await expect(entries.getByLabel('Update', { exact: true }).first()).toHaveValue('Second');
	await handles.last().press('ArrowUp');
	await expect(handles.first()).toBeFocused();
	await expect(entries.getByLabel('Topic').first()).toHaveValue('Reading');
});
