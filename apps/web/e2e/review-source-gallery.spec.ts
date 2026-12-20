import { expect, test } from '@playwright/test';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const actor = { did, handle: 'studio.example', displayName: 'Studio' };
const image = 'https://cdn.bsky.app/sky.png';
const cid = 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy';
const date = '2026-03-01T10:00:00Z';
function item(video: boolean) {
	return {
		post: {
			uri: `at://${did}/app.bsky.feed.post/${video ? 'clip' : 'photo'}`,
			cid,
			author: actor,
			indexedAt: date,
			record: { $type: 'app.bsky.feed.post', text: 'Post body', createdAt: date },
			embed: video
				? { $type: 'app.bsky.embed.video#view', cid, playlist: 'https://video.bsky.app/watch.m3u8' }
				: {
						$type: 'app.bsky.embed.images#view',
						images: [{ thumb: image, fullsize: image, alt: 'Blue sky' }]
					}
		}
	};
}

test('Bluesky Media stays a photo gallery through guest reload and Preview', async ({
	page,
	context,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	let videoOnly = false;
	await context.routeWebSocket(/.*/, () => {});
	await context.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() !== 'GET') return route.abort();
		if (url.origin === origin) return route.continue();
		if (url.href === image)
			return route.fulfill({
				contentType: 'image/png',
				body: Buffer.from(
					'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
					'base64'
				)
			});
		if (url.pathname.endsWith('getProfile')) return route.fulfill({ json: actor });
		if (
			url.pathname.endsWith('getAuthorFeed') &&
			url.searchParams.get('filter') === 'posts_with_media'
		)
			return route.fulfill({
				json: { feed: videoOnly ? [item(true)] : [item(true), item(false)] }
			});
		return route.abort();
	});
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const plus = page.locator('[data-plus]');
	const photo = page.locator('[data-layout="Grid"] img[data-photo]');
	async function checkPhoto() {
		await expect(photo).toHaveCount(1);
		await expect(photo).toHaveAttribute('alt', 'Blue sky');
		await expect
			.poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth))
			.toBeGreaterThan(0);
		await expect(page.locator('[data-post-carousel]')).toHaveCount(0);
		await expect(page.getByText('Post body')).toHaveCount(0);
	}
	await page.goto('/?layout=blank');
	await button('Start editing: Blank').click({ timeout: 90000 });
	await plus.click({ timeout: 60000 });
	await page.getByRole('tab', { name: 'Layouts' }).click();
	await button('Gallery').click();
	const section = page.locator('[data-section=gallery]');
	await section.getByRole('button', { name: 'Connect a source' }).click();
	await button('Bluesky').click();
	const input = page.getByPlaceholder('Handle, profile or post link');
	await input.fill('https://bsky.app/profile/studio.example');
	await input.press('Enter');
	// An empty gallery offers photos only: no Posts and Photos filter, no single posts.
	await expect(page.getByRole('group', { name: 'Show' })).toHaveCount(0);
	await expect(page.locator('[data-post]')).toHaveCount(0);
	await button('Recent photos').click();
	await checkPhoto();
	await expect(section.locator('[data-free]')).toHaveCount(0);
	await section.hover();
	await expect(button('Layout: Gallery')).toBeVisible();
	await section.locator('[data-source-button]').click();
	const editor = page.locator('[data-source-editor]');
	for (let i = 0; i < 3; i++) await editor.getByRole('button', { name: 'Show fewer' }).click();
	await expect(editor.locator('output')).toHaveText('3');
	await page.keyboard.press('Escape');
	await expect(button('Layout: Gallery')).toHaveCount(1);
	await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
	await page.reload();
	await checkPhoto();
	await button('Preview').click();
	await button('Edit').waitFor();
	await checkPhoto();
	videoOnly = true;
	await page.reload();
	await expect(page.getByText('No photos in these posts.')).toBeVisible();
	await expect(photo).toHaveCount(0);
	await expect(section.locator('[data-free]')).toHaveCount(0);
	await expect(section.locator('[data-source-button]')).toHaveCount(1);
	await plus.click();
	const search = page.getByLabel('Search, or paste a link');
	await search.fill('Grid');
	await search.press('Enter');
	await expect(page.locator('[data-section]')).toHaveCount(2);
	await expect(page.locator('[data-section]').last()).toHaveAttribute('data-section', 'grid');
});
