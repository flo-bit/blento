import { expect, test, type Page } from '@playwright/test';
import { savedSection } from './fixtures/saved-section.ts';
import { addCarousel } from './fixtures/gallery.ts';
import { start } from './fixtures/start.ts';
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const actor = { did, handle: 'studio.example', displayName: 'Studio' };
const image = 'https://cdn.bsky.app/sky.png';
const cid = 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy';
const item = (index: number) => {
	const date = `2026-03-0${8 - index}T10:00:00Z`;
	return {
		post: {
			uri: `at://${did}/app.bsky.feed.post/entry${index}`,
			cid,
			author: actor,
			indexedAt: date,
			record: { $type: 'app.bsky.feed.post', text: `Sky ${index}`, createdAt: date },
			embed:
				index === 0
					? {
							$type: 'app.bsky.embed.video#view',
							cid,
							playlist: 'https://video.bsky.app/watch.m3u8'
						}
					: {
							$type: 'app.bsky.embed.images#view',
							images: [1, 2, 3].map((n) => ({
								thumb: `${image}?photo=${index}.${n}`,
								fullsize: `${image}?photo=${index}.${n}`,
								alt: `Sky ${index}.${n}`
							}))
						}
		}
	};
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const shots = process.env.UPDATING_SHOTS;
test.beforeEach(async ({ page, baseURL }, info) => {
	if (new URL(baseURL!).hostname !== '127.0.0.1') throw Error('Local only');
	const owner = info.tags.includes('@owner');
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request(),
			url = new URL(request.url());
		if (request.method() !== 'GET') return route.abort();
		if (owner && url.pathname === '/src/routes/edit/try/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/OwnerEditor.svelte'`
			});
		if (url.origin === baseURL) return route.continue();
		if (url.href.startsWith(image)) {
			const names: Record<string, string> = {
				'1.1': 'coast',
				'1.2': 'city',
				'1.3': 'quay',
				'2.1': 'fuji',
				'2.2': 'sunset',
				'2.3': 'headland',
				First: 'shallows',
				Second: 'dunes'
			};
			const name = names[url.searchParams.get('photo') ?? ''] ?? 'harbor';
			return route.fulfill({ path: `static/home/preview/${name}.webp`, contentType: 'image/webp' });
		}
		if (url.pathname.endsWith('getProfile')) return route.fulfill({ json: actor });
		if (url.pathname.endsWith('getAuthorFeed'))
			return route.fulfill({ json: { feed: [0, 1, 2].map(item) } });
		return route.abort();
	});
	await page.goto(owner ? '/edit/try?picker&album&blank' : '/edit/try');
	await start(page, 'Blank');
});
async function addLayout(page: Page, name: string) {
	if (name === 'Canvas') return savedSection(page, 'canvas');
	await page.locator('[data-plus]').click();
	await page.getByRole('tab', { name: 'Layouts' }).click();
	if (name === 'Carousel') return addCarousel(page);
	await button(page, name).click();
}
async function addPhotos(page: Page, owner = false) {
	const section = page.locator('[data-section=gallery]');
	await section.getByRole('button', { name: 'Add content' }).click();
	await button(page, 'Photos').click();
	await button(page, 'Bluesky photos').click();
	if (!owner) {
		const input = page.getByPlaceholder(/Handle/);
		await input.fill(actor.handle);
		await input.press('Enter');
	}
	await button(page, 'Recent photos').click();
}
test('video-only responses keep a group editable without a nested video player', async ({
	page
}) => {
	await page.route('**/xrpc/app.bsky.feed.getAuthorFeed?*', (route) =>
		route.fulfill({ json: { feed: [item(0)] } })
	);
	await addLayout(page, 'Gallery');
	await addPhotos(page);
	const section = page.locator('[data-section=gallery]');
	await expect(section.locator('img[data-photo],video')).toHaveCount(0);
	await section.locator('[data-node]').click();
	await expect(page.locator('[data-source-editor]')).toBeVisible();
});
for (const name of ['List', 'Carousel', 'Grid', 'Canvas'])
	test(`two ${name} cards retain their own entries in authored order`, async ({ page }) => {
		await addLayout(page, name);
		const section = page.locator('[data-section]').first();
		const add = async (photos: boolean) => {
			if (name === 'Grid') await section.locator('[data-free]').first().click();
			else await section.getByRole('button', { name: 'Add content', exact: true }).click();
			await page.locator('[data-tile=app-bluesky]').click();
			if (!photos) {
				const input = page.getByPlaceholder(/Handle/);
				await input.fill(actor.handle);
				await input.press('Enter');
			}
			if (photos) await button(page, 'Photos').click();
			await button(page, photos ? 'Recent photos' : 'Recent posts').click();
		};
		await add(false);
		await expect(section).toContainText('Sky 1');
		await add(true);
		const check = async (root: typeof section) => {
			await expect(root.locator('img[data-photo]')).toHaveCount(5);
			if (name !== 'Carousel') await expect(root.locator('[data-layout=Slideshow]')).toHaveCount(1);
			if (name === 'List') {
				await expect(root.locator('[data-feed-layout=list]')).toHaveCount(0);
				await expect(root).toContainText('Sky 1');
			}
			if (name === 'Carousel') {
				const slides = root.locator('[data-layout=carousel] [data-media-id]');
				await expect(slides).toHaveCount(8);
				const ids = await slides
					.locator('.card[id]')
					.evaluateAll((nodes) => nodes.map((node) => node.id));
				expect(new Set(ids).size).toBe(ids.length);
				await expect(slides.nth(1)).toContainText('Sky 1');
				await expect(slides.nth(3).locator('img[data-photo]')).toHaveAttribute('alt', 'Sky 1.1');
			}
		};
		await check(section);
		if (name !== 'Carousel') await expect(section.locator('[data-node]')).toHaveCount(2);
		await button(page, 'Preview').click();
		await check(page.locator('[data-preview]'));
		if (name === 'Grid') {
			const rail = page.locator('[data-layout=Slideshow]');
			await button(page, 'Next slide').click();
			await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
		}
		if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
	});
for (const width of [1360, 390])
	test.describe(`${width}`, () => {
		test.use({
			viewport: { width, height: 844 },
			hasTouch: width === 390,
			isMobile: width === 390
		});
		test('manual and generated gallery photos keep authored groups through reload, removal and Undo', async ({
			page
		}) => {
			await addLayout(page, 'Gallery');
			const section = page.locator('[data-section=gallery]');
			await section.getByLabel('Upload images').setInputFiles('static/home/lisbon.webp');
			const photos = section.locator('img[data-photo]');
			await expect(photos).toHaveCount(1);
			await addPhotos(page);
			await expect(photos).toHaveCount(6);
			await expect(photos.nth(5)).toHaveAttribute('alt', 'Sky 2.2');
			const generated = section
				.locator('[data-node]')
				.filter({ has: page.locator('img[alt="Sky 1.2"]') });
			await generated.click();
			const editor = page.locator('[data-source-editor]');
			await expect(editor.locator('output')).toHaveText('5');
			await expect(editor.locator('[data-layout-choice]')).toHaveCount(0);
			await editor.getByRole('button', { name: 'Show fewer' }).click();
			await expect(photos).toHaveCount(5);
			await page.keyboard.press('Escape');
			await generated.press('ArrowLeft');
			await expect(photos.first()).toHaveAttribute('alt', 'Sky 1.1');
			await generated.getByRole('button', { name: 'Remove Photos group' }).click();
			await expect(photos).toHaveCount(1);
			await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
			await expect(photos).toHaveCount(5);
			await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
			await page.reload();
			await expect(photos).toHaveCount(5);
			await expect(photos.first()).toHaveAttribute('alt', 'Sky 1.1');
			await button(page, 'Preview').click();
			await expect(page.locator('[data-preview] img[data-photo]')).toHaveCount(5);
			if (shots) await page.screenshot({ path: `${shots}/${width}-gallery.png` });
			await page.getByRole('button', { name: 'View image fullscreen: Sky 2.1' }).click();
			await expect(page.getByRole('dialog', { name: 'Gallery' })).toBeVisible();
			await page.keyboard.press('ArrowRight');
			await expect(page.getByRole('dialog', { name: 'Gallery' })).toContainText('5 / 5');
		});
	});
test(
	'owner gallery combines uploads, five photos and a Grain album in a single lightbox',
	{ tag: '@owner' },
	async ({ page }) => {
		await addLayout(page, 'Gallery');
		const section = page.locator('[data-section=gallery]');
		await section.getByLabel('Upload images').setInputFiles('static/home/lisbon.webp');
		await addPhotos(page, true);
		await expect(section.locator('img[data-photo]')).toHaveCount(6);
		await section.getByRole('button', { name: 'Add content' }).click();
		await button(page, 'Photos').click();
		await button(page, 'Grain gallery').click();
		await page.getByLabel('Grain gallery link').fill(`at://${did}/social.grain.gallery/album`);
		await button(page, 'Link gallery').click();
		await expect(section.locator('img[data-photo]')).toHaveCount(8);
		await button(page, 'Preview').click();
		const photos = page.locator('[data-preview] img[data-photo]');
		await expect(photos).toHaveCount(8);
		await expect(photos.nth(6)).toHaveAttribute('alt', 'First');
		if (shots) await page.screenshot({ path: `${shots}/owner-gallery.png`, fullPage: true });
		await page.getByRole('button', { name: 'View image fullscreen: Sky 2.2' }).click();
		await page.keyboard.press('ArrowRight');
		await expect(page.getByRole('dialog', { name: 'Gallery' })).toContainText('7 / 8');
	}
);
