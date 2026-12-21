import { expect, test, type Page } from '@playwright/test';
import { start } from './fixtures/start.ts';

test.skip(!!process.env.E2E_PDS, 'The fictional owner belongs to the offline guest suite only.');

const river = {
	did: 'did:plc:abcdefghijklmnopqrstuvwx',
	handle: 'river.example',
	displayName: 'River Lane'
};
const ash = { did: 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb', handle: 'ash.example', displayName: 'Ash' };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// Real guest editor and IndexedDB handoff. Only the receiving owner, public profiles and thread
// are fixtures. Never send a write or look up the synthetic owner of an unsigned draft.
async function sandbox(page: Page, baseURL: string) {
	const origin = new URL(baseURL).origin;
	if (new URL(origin).hostname !== '127.0.0.1' || process.env.E2E_PDS)
		throw Error('Local guest suite only');
	let owner = false;
	const unexpected: string[] = [];
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request(),
			url = new URL(request.url());
		if (
			decodeURIComponent(url.href).includes('did:example:atmo-guest') ||
			(request.method() !== 'GET' && url.pathname !== '/api/csp-report')
		)
			unexpected.push(url.href);
		if (request.method() !== 'GET') return route.abort();
		if (owner && url.pathname === '/src/routes/edit/try/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/OwnerEditor.svelte'`
			});
		if (owner && url.pathname === '/api/session')
			return route.fulfill({ json: { did: 'did:example:owner' } });
		if (url.origin === origin) return route.continue();
		if (
			owner &&
			url.pathname.endsWith('getProfile') &&
			url.searchParams.get('actor') === 'did:example:owner'
		)
			return route.fulfill({ json: { did: 'did:example:owner', handle: 'owner.example' } });
		const actor =
			decodeURIComponent(url.href).includes(ash.did) || url.searchParams.get('q') === 'ash'
				? ash
				: river;
		if (url.pathname.endsWith('searchActorsTypeahead'))
			return route.fulfill({ json: { actors: [actor] } });
		if (url.pathname.endsWith('getProfile')) return route.fulfill({ json: actor });
		if (url.hostname === 'plc.directory')
			return route.fulfill({
				json: {
					id: actor.did,
					service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }]
				}
			});
		if (url.hostname === 'pds.example')
			return route.fulfill({ status: 404, json: { error: 'RecordNotFound' } });
		if (url.pathname.endsWith('resolveHandle')) return route.fulfill({ json: { did: river.did } });
		if (url.pathname.endsWith('getPostThread')) {
			const uri = url.searchParams.get('uri')!;
			const thread = (uri: string, text: string) => ({
				$type: 'app.bsky.feed.defs#threadViewPost',
				post: {
					uri,
					cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
					author: river,
					indexedAt: '2026-04-04T00:00:01Z',
					record: { $type: 'app.bsky.feed.post', text, createdAt: '2026-04-04T00:00:00Z' }
				}
			});
			return route.fulfill({
				json: {
					thread: {
						...thread(uri, 'Guestbook'),
						replies: [
							thread(
								`at://${river.did}/app.bsky.feed.post/3lcqwrgw7yy44`,
								uri.endsWith('33') ? 'Lovely garden' : 'Nice photos'
							)
						]
					}
				}
			});
		}
		return route.abort();
	});
	await page.goto('/edit/try');
	await start(page, 'Grid');
	return async (check: () => Promise<void>) => {
		await page.locator('[data-guest-draft=saved]').waitFor();
		await page.reload();
		await check();
		await button(page, 'Preview').click();
		await check();
		owner = true;
		await page.addInitScript(() => {
			document.cookie = 'signed_in=1; path=/';
		});
		await page.goto('/edit/try?blank');
		await button(page, 'Use this draft').click();
		await check();
		expect(unexpected).toEqual([]);
	};
}

for (const touch of [false, true])
	test.describe(touch ? 'touch' : 'desktop', () => {
		test.use({ hasTouch: touch, viewport: { width: touch ? 390 : 1360, height: 900 } });
		test('guestbook uses a public post, including on replacement', async ({ page, baseURL }) => {
			const handoff = await sandbox(page, baseURL!);
			await button(page, 'Add content').click();
			await button(page, 'Guestbook').click();
			const url = page.getByLabel('Bluesky post URL');
			const first = 'https://bsky.app/profile/river.example/post/3lcqwrgw7yy22';
			await expect(url).toBeVisible();
			await expect(button(page, 'Create new post')).toHaveCount(0);
			await url.fill('https://bsky.app/profile/river.example');
			await button(page, 'Create').click();
			await expect(page.getByText('Paste a Bluesky post URL, not a profile.')).toBeVisible();
			await url.fill(`${first}?utm_source=test`);
			await button(page, 'Create').click();
			await expect(page.getByText('Nice photos', { exact: true })).toBeVisible();
			await button(page, 'Change source').click();
			await expect(url).toHaveValue(first);
			await expect(button(page, 'Post to Bluesky & Create')).toHaveCount(0);
			const second = first.replace(/22$/, '33');
			await url.fill(second);
			await button(page, 'Save').click();
			const check = async () => {
				await expect(page.getByText('Lovely garden', { exact: true })).toBeVisible();
				await expect(page.locator('.guestbook a.reply-link')).toHaveAttribute('href', second);
			};
			await check();
			await handoff(check);
			const book = page.locator('[data-node][aria-label=Guestbook]');
			if (touch) await book.tap({ position: { x: 12, y: 12 } });
			else await book.hover();
			await button(page, 'Change source').click();
			await expect(url).toHaveValue(second);
			await button(page, 'Create new post').click();
			await expect(page.getByLabel('Post text')).toHaveValue(/atmo.page\/p\/did:example:owner/);
			await button(page, 'Cancel').click();
		});
		test('friends collects accounts before insertion and preserves edits', async ({
			page,
			baseURL
		}) => {
			const handoff = await sandbox(page, baseURL!);
			await button(page, 'Add content').click();
			await page.getByRole('searchbox').fill('Friends');
			await button(page, 'Friends Social').click();
			const add = button(page, 'Add card');
			await expect(add).toBeDisabled();
			await button(page, 'Cancel').click();
			await expect(page.locator('[data-node][aria-label=Friends]')).toHaveCount(0);
			await button(page, 'Add content').click();
			await button(page, 'More apps').click();
			await button(page, 'Friends').click();
			const choose = async (name: string) => {
				await page.getByRole('combobox', { name: 'Add a friend' }).fill(name);
				const option = page.getByRole('option', { name: new RegExp(`@${name}.example`) });
				if (touch) await option.tap();
				else await option.click();
			};
			await choose('river');
			await add.click();
			await expect(page.locator('a[href="https://bsky.app/profile/river.example"]')).toBeVisible();
			await button(page, 'Edit friends').click();
			await choose('ash');
			await page.getByRole('dialog').getByRole('button', { name: 'Remove friend' }).first().click();
			await page.keyboard.press('Escape');
			const check = async () => {
				await expect(page.locator('a[href="https://bsky.app/profile/ash.example"]')).toBeVisible();
				await expect(page.locator('a[href="https://bsky.app/profile/river.example"]')).toHaveCount(
					0
				);
			};
			await check();
			await handoff(check);
		});
	});
