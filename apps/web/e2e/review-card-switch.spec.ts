import { expect, test } from '@playwright/test';

const actors = ['first', 'second', 'third'].map((name, i) => ({
	did: `did:plc:${String.fromCharCode(97 + i).repeat(24)}`,
	handle: `${name}.example`,
	displayName: name
}));
const cid = 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy';
const uri = (did: string) => `at://${did}/app.bsky.feed.post/pin`;

test.skip(!!process.env.E2E_PDS, 'Local guest suite only');
for (const width of [1280, 340])
	test(`live card changes and keyboard boundaries at ${width}px`, async ({ page, baseURL }) => {
		if (new URL(baseURL!).hostname !== '127.0.0.1') throw Error('Local Vite only');
		await page.setViewportSize({ width, height: 900 });
		await page.routeWebSocket('**/*', (socket) => socket.close());
		const delayed = Promise.withResolvers<void>();
		const requested = Promise.withResolvers<void>();
		await page.route('**/*', async (route) => {
			const url = new URL(route.request().url());
			if (route.request().method() !== 'GET') return route.abort();
			if (url.origin === new URL(baseURL!).origin) return route.continue();
			if (url.pathname.endsWith('getProfile')) {
				const who = actors.find((a) => [a.did, a.handle].includes(url.searchParams.get('actor')!))!;
				return route.fulfill({ json: { ...who, pinnedPost: { uri: uri(who.did), cid } } });
			}
			if (url.pathname.endsWith('getPosts')) {
				const author = actors.find((a) => uri(a.did) === url.searchParams.get('uris'))!;
				if (author === actors[1]) {
					requested.resolve();
					await delayed.promise;
				}
				return route.fulfill({
					json: {
						posts: [
							{
								uri: uri(author.did),
								cid,
								author,
								record: {
									$type: 'app.bsky.feed.post',
									text: `Pin from ${author.displayName}`,
									createdAt: '2026-04-01T10:00:00Z'
								},
								indexedAt: '2026-04-01T10:00:00Z'
							}
						]
					}
				});
			}
			if (url.pathname.endsWith('getListenbrainzNowPlaying'))
				return route.fulfill({
					json: {
						listen: {
							track: `Track from ${url.searchParams.get('user')}`,
							artist: 'Band',
							playedAt: '2026-12-07T12:00:00.000Z'
						}
					}
				});
			return route.abort();
		});
		await page.goto('/edit/try');
		await page.evaluate(async (did) => {
			const path = '/e2e/fixtures/card-switch.ts';
			await (await import(path)).seed(did);
		}, actors[0].did);
		await page.reload();
		const grid = page.locator('[data-section=grid]');
		const pin = grid.locator('[data-node][aria-label="Pinned post"]');
		await expect(pin).toContainText('Pin from first');
		const clock = grid.locator('.countdown');
		await clock.evaluate((el) => {
			el.style.width = '140px';
		});
		await expect(clock.getByText('sec', { exact: true })).toBeVisible();
		await expect(clock.getByText('hrs', { exact: true })).toBeHidden();
		expect(await clock.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
		const reader = pin.locator('[data-pinned] button').first();
		await reader.evaluate((el) => el.focus());
		await expect(reader).not.toBeFocused();
		const change = async (name: string) => {
			await pin.hover();
			await pin.getByRole('button', { name: 'Change account' }).click();
			await page.getByRole('button', { name: 'Change', exact: true }).click();
			const input = page.getByPlaceholder('Handle or Bluesky profile link');
			await input.fill(`${name}.example`);
			await input.press('Enter');
			await expect(input).not.toBeVisible();
		};
		await change('second');
		await expect(pin).not.toContainText('Pin from first');
		await requested.promise;
		await change('third');
		await expect(pin).toContainText('Pin from third');
		const late = page.waitForResponse(
			(response) => new URL(response.url()).searchParams.get('uris') === uri(actors[1].did)
		);
		delayed.resolve();
		await (await late).finished();
		await page.evaluate(
			() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
		);
		await expect(pin).toContainText('Pin from third');
		const undo = page.getByRole('button', { name: 'Undo', exact: true });
		await undo.click();
		// The editor groups rapid edits on the same node into a single undo step.
		await expect(pin).toContainText(/Pin from (first|second)/);
		if ((await pin.innerText()).includes('Pin from second')) await undo.click();
		await expect(pin).toContainText('Pin from first');
		const music = grid.locator('[data-node]').filter({ hasText: 'Track from first' });
		await music.hover();
		await music.getByRole('button', { name: 'Change source' }).click();
		await page
			.getByPlaceholder('username or https://listenbrainz.org/user/username')
			.fill('second');
		await page.getByRole('button', { name: 'Create', exact: true }).click();
		await expect(grid).toContainText('Track from second');
		await undo.click();
		await expect(grid).toContainText('Track from first');
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
		const preview = page.locator('[data-preview] [data-pinned] button').first();
		await preview.focus();
		await expect(preview).toBeFocused();
	});

test('collection links are available only in Preview, not in the editing tab order', async ({
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const url = new URL(route.request().url());
		if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
		if (url.pathname === '/src/routes/edit/try/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/corners/EditorCorners.svelte'`
			});
		return route.continue();
	});
	await page.goto('/edit/try');
	const link = page.locator('.atmosphere a').first();
	await expect(link).toBeAttached();
	await link.evaluate((el) => el.focus());
	await expect(link).not.toBeFocused();
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await page.locator('[data-preview] .atmosphere a').first().focus();
	await expect(link).toBeFocused();
});
