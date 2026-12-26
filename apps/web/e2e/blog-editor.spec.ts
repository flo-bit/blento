import { expect, test } from '@playwright/test';

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';

test('code highlighting recovers from a failed load without losing the draft', async ({
	page,
	baseURL
}) => {
	// Signed in only as far as the page asks; nothing is published. The server clears the hint
	// cookie, as there is no session, so the page sets it.
	await page.addInitScript(() => (document.cookie = 'signed_in=1; path=/'));
	await page.route('**/api/session', (route) => route.fulfill({ json: { did: DID } }));
	await page.route(
		(url) => url.origin !== new URL(baseURL!).origin,
		(route) => route.abort()
	);
	let failing = true;
	let failed = 0;
	await page.route('**/rich-text-editor/languages.ts*', (route) => {
		if (!failing) return route.fallback();
		failed++;
		return route.fulfill({ status: 503, body: '' });
	});

	await page.goto(`/${DID}/blog/new`);
	const editor = page.locator('.tiptap');
	await expect(editor).toBeVisible();
	await editor.click();
	await page.keyboard.type('Before the code');
	await page.keyboard.press('Enter');
	await page.keyboard.type('```js ');
	await page.keyboard.type('const a = 1;');
	await expect.poll(() => failed).toBeGreaterThan(0);
	const draft = () => page.evaluate(() => localStorage.getItem('blog-draft') ?? '');
	await expect.poll(draft).toContain('const a = 1;');
	await expect(editor.locator('.hljs-keyword')).toHaveCount(0);

	failing = false;
	const before = await draft();
	await page.evaluate(() => window.dispatchEvent(new Event('online')));
	await expect(editor.locator('.hljs-keyword')).toHaveText('const');
	await expect(editor.locator('pre')).toHaveText('const a = 1;');
	expect(await draft()).toBe(before);

	await page.reload();
	await expect(editor).toContainText('Before the code');
	await expect(editor.locator('.hljs-keyword')).toHaveText('const');
});
