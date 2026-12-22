import { start } from './fixtures/start.ts';
import { expect, test, type Page } from '@playwright/test';

// The Bluesky picker and the live pinned post, against a fake AppView. `pins` changes between
// reloads to prove a repin shows without an edit.
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const owner = { did: 'did:example:owner', handle: 'owner.example', displayName: 'Owner' };
const actor = {
	did: 'did:plc:abcdefghijklmnopqrstuvwx',
	handle: 'river.example',
	displayName: 'River Lane'
};
const photo = 'https://cdn.bsky.app/studio.webp';
const poster = 'https://video.bsky.app/poster.jpg';
const cid = 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy';
const dir = process.env.PICKER_SHOTS ?? '/tmp/atmo-bluesky-pin';
const shot = (page: Page, name: string) =>
	page.screenshot({ path: `${dir}/${name}.png` }).catch(() => {});
const uri = (who: { did: string }, key: string) => `at://${who.did}/app.bsky.feed.post/${key}`;

function view(who: typeof actor, key: string, text: string, embed?: 'photo' | 'video') {
	return {
		uri: uri(who, key),
		cid,
		author: who,
		embed:
			embed === 'photo'
				? {
						$type: 'app.bsky.embed.images#view',
						images: [{ thumb: photo, fullsize: photo, alt: `${text} photo` }]
					}
				: embed === 'video'
					? {
							$type: 'app.bsky.embed.video#view',
							cid,
							playlist: 'https://video.bsky.app/watch/x.m3u8',
							thumbnail: poster
						}
					: undefined,
		record: { $type: 'app.bsky.feed.post', text, createdAt: '2026-04-01T10:00:00Z' },
		indexedAt: '2026-04-01T10:00:00Z'
	};
}
const all = [owner, actor].flatMap((who) => [
	view(who, 'p1', `Pinned thoughts from ${who.displayName}`),
	view(who, 'p2', `New pin from ${who.displayName}`),
	view(who, 'l1', `Latest from ${who.displayName}`, 'photo'),
	view(who, 'v1', `Clip from ${who.displayName}`, 'video')
]);

let pins: Record<string, string | undefined> = {};

test.skip(!!process.env.E2E_PDS, 'Offline guest suite only.');
test.beforeEach(async ({ page, baseURL }, info) => {
	if (new URL(baseURL!).hostname !== '127.0.0.1') throw Error('Local Vite only');
	pins = { [owner.did]: uri(owner, 'p1'), [actor.did]: uri(actor, 'p1') };
	const asOwner = info.tags.includes('@owner');
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request(),
			url = new URL(request.url());
		if (request.method() !== 'GET') return route.abort();
		if (asOwner && url.pathname === '/src/routes/edit/try/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/OwnerEditor.svelte'`
			});
		if (url.origin === new URL(baseURL!).origin) return route.continue();
		if (url.href === photo || url.href === poster)
			return route.fulfill({ path: 'static/home/lisbon.webp', contentType: 'image/webp' });
		if (url.pathname.endsWith('searchActorsTypeahead'))
			return route.fulfill({ json: { actors: [actor] } });
		if (url.pathname.endsWith('getProfile')) {
			const id = url.searchParams.get('actor');
			const who = id === owner.did || id === owner.handle ? owner : actor;
			const pin = pins[who.did];
			return route.fulfill({ json: { ...who, ...(pin ? { pinnedPost: { uri: pin, cid } } : {}) } });
		}
		if (url.pathname.endsWith('getPosts')) {
			const wanted = url.searchParams.getAll('uris');
			return route.fulfill({ json: { posts: all.filter((p) => wanted.includes(p.uri)) } });
		}
		if (url.pathname.endsWith('getAuthorFeed')) {
			const who = url.searchParams.get('actor') === actor.did ? actor : owner;
			const media = url.searchParams.get('filter') === 'posts_with_media';
			const feed = all
				.filter((p) => p.author === who && (!media || p.embed))
				.map((post) => ({ post }));
			return route.fulfill({ json: { feed } });
		}
		return route.abort();
	});
	await page.goto('/edit/try');
	// The owner fixture opens a stored page that already has a Grid.
	if (!asOwner) await start(page, 'Grid');
});

for (const width of [1360, 390]) {
	test(`Photos opens Bluesky directly into photos at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 844 });
		await page.locator('[data-section=grid] [data-free]').first().click();
		await button(page, 'Photos').click();
		await button(page, 'Bluesky photos').click();
		const input = page.getByPlaceholder('Handle, profile or post link');
		await input.fill(actor.handle);
		await input.press('Enter');
		await expect(button(page, 'Recent photos')).toBeVisible();
		await expect(button(page, 'Recent posts')).toHaveCount(0);
		const photo = page.locator('[data-photos] button');
		await expect(photo).toHaveCount(1);
		await shot(page, `bluesky-photos-${width}`);
		await photo.click();
		await expect(
			page.locator('[data-section=grid] img[alt="Latest from River Lane photo"]')
		).toBeVisible();
		await page.getByTitle('Undo', { exact: true }).click();
		await expect(page.locator('[data-section=grid] [data-node]')).toHaveCount(0);
	});
}

async function openBluesky(page: Page) {
	await page.locator('[data-section=grid] [data-free]').first().click();
	await button(page, 'Posts').click();
	await expect(page.locator('[data-integration=bluesky]')).toBeVisible();
}

for (const width of [1280, 390, 320]) {
	test(`picker filters and copies at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 844 });
		await openBluesky(page);
		const panel = page.locator('[data-integration=bluesky]');
		const input = panel.getByPlaceholder('Handle, profile or post link');
		await input.fill(`https://bsky.app/profile/${actor.handle}`);
		await input.press('Enter');
		await expect(panel.locator('[data-account]')).toContainText('River Lane');
		await expect(panel.locator('[data-account]')).toContainText('@river.example');
		const filters = panel.getByRole('group', { name: 'Show' });
		await expect(filters.getByRole('button', { name: 'Posts' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		for (const name of ['Latest post', 'Pinned post', 'Recent posts'])
			await expect(button(page, name)).toBeVisible();
		await expect(panel.locator('[data-post]')).toHaveCount(4);
		await expect(panel.locator('[data-post] img')).toHaveCount(2);
		// No author or handle repeated on each row: the text and a date only.
		await expect(panel.locator('[data-post]').first()).not.toContainText('@river.example');
		await expect(panel.locator('[data-post]').first()).toContainText('Apr 1');
		await shot(page, `picker-posts-${width}`);
		await filters.getByRole('button', { name: 'Photos' }).click();
		await expect(button(page, 'Recent photos')).toBeVisible();
		await expect(button(page, 'Pinned post')).toHaveCount(0);
		await expect(panel.locator('[data-photos] button')).toHaveCount(1);
		const box = await panel.boundingBox();
		expect(box!.width).toBeLessThanOrEqual(width);
		await shot(page, `picker-photos-${width}`);
		await panel.locator('[data-photos] button').first().click();
		await expect(
			page.locator('[data-section=grid] img[alt="Latest from River Lane photo"]')
		).toBeVisible();
	});
}

test('searching never offers the wrong pin and account changes can be cancelled', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await openBluesky(page);
	const input = page.getByPlaceholder('Handle, profile or post link');
	await input.fill(actor.handle);
	await expect(button(page, 'My pinned post')).toHaveCount(0);
	await input.press('Enter');
	await button(page, 'Change').click();
	await expect(input).toBeFocused();
	await input.fill('not a handle');
	await button(page, 'Use').click();
	await expect(page.getByRole('alert')).toContainText('Account not found');
	await expect(button(page, 'Pinned post')).toHaveCount(0);
	await button(page, 'Cancel').click();
	await expect(button(page, 'Change')).toBeFocused();
	await expect(button(page, 'Pinned post')).toBeVisible();
	await expect(page.locator('[data-account]')).toContainText('@river.example');
});

test('a pasted post link lists just that post, and Show all goes back', async ({ page }) => {
	await openBluesky(page);
	const input = page.getByPlaceholder('Handle, profile or post link');
	await input.fill(`https://bsky.app/profile/${actor.handle}/post/v1`);
	await input.press('Enter');
	const rows = page.locator('[data-post]');
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('Clip from River Lane');
	await expect(rows.locator('img')).toHaveCount(1);
	await button(page, 'Show all').click();
	await expect(rows).toHaveCount(4);
	await rows.filter({ hasText: 'Clip from River Lane' }).click();
	await expect(page.locator('[data-section=grid]')).toContainText('Clip from River Lane');
});

test("another account's pin is labelled as theirs and follows a repin", async ({ page }) => {
	await openBluesky(page);
	const input = page.getByPlaceholder('Handle, profile or post link');
	await input.fill(actor.handle);
	await input.press('Enter');
	await button(page, 'Pinned post').click();
	const grid = page.locator('[data-section=grid]');
	await expect(grid).toContainText('Pinned thoughts from River Lane');
	await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
	pins[actor.did] = uri(actor, 'p2');
	await page.reload();
	await expect(grid).toContainText('New pin from River Lane');
	await expect(grid).not.toContainText('Pinned thoughts from River Lane');
	pins[actor.did] = undefined;
	await page.reload();
	await expect(grid).toContainText('No pinned post on this account');
	await expect(grid).not.toContainText('Latest from River Lane');
	await button(page, 'Preview').click();
	await expect(page.locator('[data-preview]')).toContainText('No pinned post');
	await expect(page.locator('[data-preview]')).not.toContainText('Pin a post');
});

test('a guest gets My pinned post with a sign-in note', async ({ page }) => {
	await openBluesky(page);
	await button(page, 'My pinned post').click();
	await expect(page.locator('[data-section=grid]')).toContainText(
		'Sign in to show your pinned post'
	);
	await button(page, 'Preview').click();
	await expect(page.locator('[data-preview]')).toContainText(
		'Shows your pinned post after sign-in'
	);
});

test(
	"the owner's pinned post follows a repin, with guidance when nothing is pinned",
	{ tag: '@owner' },
	async ({ page }) => {
		await openBluesky(page);
		const panel = page.locator('[data-integration=bluesky]');
		await expect(panel.locator('[data-account]')).toContainText('@owner.example');
		await shot(page, 'owner-picker');
		await button(page, 'My pinned post').click();
		const grid = page.locator('[data-section=grid]');
		await expect(grid).toContainText('Pinned thoughts from Owner');
		await shot(page, 'owner-pinned');
		pins[owner.did] = uri(owner, 'p2');
		await page.reload();
		await expect(grid).toContainText('New pin from Owner');
		pins[owner.did] = uri(owner, 'deleted');
		await page.reload();
		await expect(grid).toContainText('Pinned post unavailable');
		pins[owner.did] = undefined;
		await page.reload();
		await expect(grid).toContainText('Pin a post on Bluesky');
		await expect(grid).not.toContainText('Latest from Owner');
		await shot(page, 'owner-no-pin');
	}
);

test('Add another account accepts only Bluesky accounts', async ({ page }) => {
	await openBluesky(page);
	const input = page.getByPlaceholder('Handle, profile or post link');
	await input.fill(actor.handle);
	await input.press('Enter');
	await button(page, 'Recent posts').click();
	const card = page.locator('[data-node]').filter({ hasText: 'Latest from River Lane' });
	await card.first().hover();
	await button(page, 'Edit Posts').click();
	const editor = page.locator('[data-source-editor]');
	await editor.getByRole('button', { name: 'Add another account' }).click();
	await expect(editor.getByPlaceholder(/Handle/)).toBeVisible();
	// A source list takes feeds only: no pin, single posts or photos to copy.
	await expect(editor.getByRole('button', { name: /Pinned post/ })).toHaveCount(0);
	await expect(editor.locator('[data-post]')).toHaveCount(0);
	await shot(page, 'add-another-source');
});

test('Now > Bluesky offers the own Latest post even after another account was chosen', async ({
	page
}) => {
	// Choose River once, so the editor remembers that account for this session.
	await openBluesky(page);
	const input = page.getByPlaceholder('Handle, profile or post link');
	await input.fill(actor.handle);
	await input.press('Enter');
	await expect(page.locator('[data-account]')).toContainText('@river.example');
	await page.keyboard.press('Escape');
	await page.locator('[data-plus]').click();
	await page.getByLabel('Search, or paste a link').fill('Now');
	await page.getByRole('button', { name: /^Now Layout/ }).click();
	const now = page.locator('[data-section=now]');
	await expect(now).toBeVisible();
	await now.hover();
	await now.getByRole('button', { name: '+ Card', exact: true }).click();
	await button(page, 'Posts').click();
	const panel = page.locator('[data-integration=bluesky]');
	// Now takes only the owner's own Latest post: no account switch, no other rows.
	await expect(button(page, 'Latest post')).toBeVisible();
	await expect(panel.locator('[data-account]')).toHaveCount(0);
	await expect(panel.getByRole('group', { name: 'Show' })).toHaveCount(0);
	await expect(button(page, 'Pinned post')).toHaveCount(0);
	await shot(page, 'now-bluesky');
	await button(page, 'Latest post').click();
	await expect(now.locator('[data-node]')).toHaveCount(1);
});

test('a lookup still running when the picker closes never adds or switches anything', async ({
	page
}) => {
	let release!: () => void;
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/app.bsky.actor.getProfile?actor=slow.example', async (route) => {
		await held;
		await route.fulfill({ json: { ...actor, handle: 'slow.example' } });
	});
	await openBluesky(page);
	const input = page.getByPlaceholder('Handle, profile or post link');
	await input.fill('slow.example');
	await button(page, 'Use').click();
	await button(page, 'Back').click();
	await button(page, 'Posts').click();
	release();
	await page.waitForTimeout(500);
	// The new picker starts again from the account search, not from the abandoned lookup.
	await expect(page.locator('[data-account]')).toHaveCount(0);
	await expect(page.getByPlaceholder('Handle, profile or post link')).toHaveValue('');
	await expect(page.locator('[data-section=grid] [data-node]')).toHaveCount(0);
});
