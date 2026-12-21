import { chromium, expect } from '@playwright/test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { origin } from './options.mjs';

const out = await mkdtemp(join(tmpdir(), 'publish-stories-'));
console.log(out);
const browser = await chromium.launch();
const examples = [
	['gallery', 'light', 1280],
	['carousel', 'dark', 390],
	['links&theme=Swiss&colors=Marble', 'light', 390],
	['gallery&theme=Blueprint&colors=Diazo', 'dark', 1280],
	['gallery&theme=Scrapbook', 'light', 390, 'custom'],
	['links&theme=Terminal', 'dark', 390, 'long'],
	['grid', 'light', 1280],
	['grid', 'light', 390],
	['grid&theme=Blueprint&colors=Diazo', 'dark', 1280, 'edited'],
	['grid&theme=Blueprint&colors=Diazo', 'dark', 390, 'edited'],
	['grid', 'light', 390, 'custom'],
	['grid', 'light', 1280, 'long'],
	['grid', 'light', 390, 'mixed'],
	['grid&theme=Blueprint&colors=Diazo', 'light', 1280],
	['grid&theme=Blueprint&colors=Diazo', 'dark', 390],
	['grid&theme=Candy&colors=Bonbon', 'light', 1280],
	['grid&theme=Candy&colors=Bonbon', 'light', 390],
	['gallery', 'light', 390],
	['carousel', 'dark', 1280, 'rail'],
	['carousel', 'light', 390, 'rail'],
	['gallery&theme=Blueprint&colors=Diazo', 'dark', 390, 'framed'],
	['gallery&theme=Scrapbook', 'light', 1280, 'masonry'],
	['grid', 'light', 1280, 'media-grid'],
	['grid', 'light', 390, 'media-grid'],
	['music', 'dark', 1280],
	['music', 'dark', 390],
	['grid', 'light', 1280, 'players'],
	['grid', 'light', 390, 'players'],
	['gallery', 'dark', 390, 'sparse'],
	['grid&theme=Blueprint&colors=Diazo', 'light', 390, 'profile-gallery'],
	['carousel', 'light', 1280, 'rail'],
	['gallery&theme=Blueprint&colors=Diazo', 'dark', 1280, 'framed'],
	['links&theme=Swiss&colors=Marble', 'light', 1280],
	['feed', 'light', 1280, 'text'],
	['feed', 'light', 390, 'text'],
	['feed', 'light', 390, 'list'],
	['carousel', 'light', 1280],
	['carousel', 'light', 390],
	['carousel', 'light', 1280, 'buttons'],
	['carousel', 'light', 390, 'buttons'],
	['carousel', 'light', 1280, 'contrast'],
	['carousel', 'light', 390, 'contrast']
];

// Keep the real Split records and upload tasks. Change only the first panel's fields and sides.
function splitStarter(variant) {
	const put = IDBObjectStore.prototype.put;
	IDBObjectStore.prototype.put = function (value, key) {
		if (this.name === 'local' && key === 'draft') {
			const { doc } = value;
			const [intro, , last] = doc.pages[0].value.sections;
			if (intro.preset !== 'split' || last.preset !== 'split') throw Error('Expected Paper Zoo');
			const [heading, text, photo] = intro.children;
			if (variant === 'buttons') {
				doc.site.value.name = 'Kiln & Co';
				doc.site.value.description = 'Small-batch prints from a garage in Porto.';
				heading.content.text = 'Open studio, every Saturday';
				text.content.text = 'Come cut a stencil, or just watch the ink dry with a coffee.';
				for (const [id, title] of [
					['book', 'Book a table'],
					['map', 'Find us']
				])
					intro.children.push({
						id,
						kind: 'leaf',
						content: {
							$type: 'page.atmo.content#link',
							uri: `https://studio.example/${id}`,
							title
						},
						presentation: { $type: 'page.atmo.presentation#button' }
					});
				photo.style = { imageFrame: { ratio: 'original', x: 820, y: 300, zoom: 170 } };
				intro.style = {
					block: {
						side: 'right',
						photoWidth: 38,
						shape: 'portrait',
						position: 4,
						tone: 'accent',
						order: 'text',
						phoneFrame: { x: 100, y: 900, zoom: 120 }
					},
					section: { width: 'normal', corners: 'round' }
				};
				last.style.section = { hidden: true };
				last.children[0].content.text = 'Hidden panel';
			} else {
				photo.style = { splitSide: 'media' };
				text.style = { splitSide: 'copy', surface: 'base' };
				text.content.text =
					'Prints ship flat, signed and numbered. New editions every first Friday.';
				heading.content.text = 'Displaced heading';
				intro.style.block = { side: 'left', photoWidth: 62, tone: 'accent' };
			}
		}
		return put.call(this, value, key);
	};
}

// Give the Feed starter a longer opening Text, or start directly with its generated List.
function feedStarter(variant) {
	const put = IDBObjectStore.prototype.put;
	IDBObjectStore.prototype.put = function (value, key) {
		if (this.name === 'local' && key === 'draft') {
			const { sections } = value.doc.pages[0].value;
			if (sections[0].preset !== 'text' || !sections[1].generatedChildren)
				throw Error('Expected the Feed starter');
			if (variant === 'list') sections.shift();
			else
				sections[0].content.text +=
					'\n\n## Field notes\n\nI spent the week mapping quiet streets on the east side. The [route](https://trails.example/notes?draft=private) is ready to try.\n\n- Saturday: river walk\n- Sunday: photo swap';
		}
		return put.call(this, value, key);
	};
}

// Change only the starter written by this test's fresh homepage. Neither the fixture
// build nor the app has a switch, alternate layout or source rewrite for these cases.
function changeStarter(variant) {
	const put = IDBObjectStore.prototype.put;
	IDBObjectStore.prototype.put = function (value, key) {
		if (this.name === 'local' && key === 'draft') {
			const { children } = value.doc.pages[0].value.sections.find((s) => s.preset === 'grid');
			const city = children.find((node) => node.id === 'preview-city');
			if (!city || children.length !== 6) throw Error('Expected the Osaka starter');
			if (variant === 'edited') {
				for (const { placement } of children) {
					const { wide, default: phone } = placement;
					wide.x = (wide.x + 4) % 8;
					phone.y = phone.y < 7 ? phone.y + 6 : phone.y < 13 ? phone.y - 7 : phone.y + 2;
				}
				city.style.imageFrame = { ratio: 'original', x: 900, y: 180, zoom: 145 };
				children.push({
					id: 'preview-note',
					kind: 'leaf',
					content: {
						$type: 'page.atmo.content#text',
						format: 'markdown',
						text: 'Notes from the night train'
					},
					style: { surface: 'accent', look: 'display', align: 'center', verticalAlign: 'center' },
					placement: {
						$type: 'page.atmo.placement#gridCell',
						default: { x: 0, y: 13, width: 8, height: 2 },
						wide: { x: 0, y: 6, width: 8, height: 2 }
					}
				});
			} else {
				const extra = [
					{ $type: 'page.atmo.content#link', uri: 'https://github.com/mina' },
					{ $type: 'page.atmo.content#link', uri: 'https://bsky.app/profile/mina.example' },
					{
						$type: 'page.atmo.content#link',
						uri: 'https://www.example.com/posts',
						title: 'Notebook'
					},
					{
						$type: 'page.atmo.content#embed',
						provider: 'spotify',
						uri: 'https://open.spotify.com/playlist/OfflineExample'
					}
				];
				extra.forEach((content, i) =>
					children.push({
						id: `extra-${i}`,
						kind: 'leaf',
						content,
						...(i < 2 && { presentation: { $type: 'page.atmo.presentation#icon' } }),
						placement: {
							$type: 'page.atmo.placement#gridCell',
							default: { x: i * 2, y: 17, width: 2, height: 2 },
							wide: { x: i * 2, y: 6, width: 2, height: 2 }
						}
					})
				);
			}
		}
		return put.call(this, value, key);
	};
}

// Reuse actual starter uploads, including their IDs, in other saved layouts.
// This runs in the test browser only, before normal editing, review and publication.
function mediaStarter(variant) {
	const put = IDBObjectStore.prototype.put;
	IDBObjectStore.prototype.put = function (value, key) {
		if (this.name !== 'local' || key !== 'draft') return put.call(this, value, key);
		const doc = value.doc;
		const page = doc.pages[0].value;
		const sections = page.sections;
		const flow = (preset, children, block) => ({
			id: 'media-opening',
			kind: 'container',
			preset,
			children,
			layout: { $type: 'page.atmo.layout#flow', direction: 'vertical' },
			style: { section: { width: 'wide' }, block }
		});
		if (variant === 'rail') {
			// The Paper Zoo starter itself is three Split sections, not a Carousel.
			const slides = sections.map((section) => section.children[2]);
			page.sections = [flow('carousel', slides, { size: 'Large', gap: 'Medium' })];
		} else if (['masonry', 'framed', 'sparse'].includes(variant)) {
			const photos = sections[1].children.reverse();
			if (variant === 'sparse') photos.splice(1);
			photos[0].label = 'Sunset';
			photos[0].style = { imageFrame: { ratio: 'portrait', x: 680, y: 720, zoom: 132 } };
			sections[1] = flow('gallery', photos, {
				layout: variant === 'masonry' ? 'Masonry' : 'Grid',
				columns: 3,
				gapPx: 18,
				rounded: true,
				frameHeight: 125
			});
		} else {
			const grid = sections[1];
			const photo = (name) => grid.children.find((child) => child.id === `preview-${name}`);
			const embed = (id, uri, title, provider = 'plyrfm') => ({
				id,
				kind: 'leaf',
				content: { $type: 'page.atmo.content#embed', uri, provider, ...(title && { title }) }
			});
			const cell = ([x, y, width, height]) => ({ x, y, width, height });
			const place = (node, phone, wide) => ({
				...node,
				placement: { $type: 'page.atmo.placement#gridCell', default: cell(phone), wide: cell(wide) }
			});
			const video = embed(
				'film',
				'https://www.youtube.com/watch?v=WhWc3b3KhnY',
				'Spring',
				'youtube'
			);
			const track = embed('track', 'https://plyr.fm/track/1', 'Transit');
			const album = embed(
				'album',
				'https://plyr.fm/album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s'
			);
			album.style = { look: 'album' };
			if (variant === 'profile-gallery') {
				const photos = [photo('city'), photo('fuji')];
				for (const node of photos) delete node.placement;
				sections[1] = flow('gallery', photos, { layout: 'Grid', columns: 1, frameHeight: 70 });
			} else if (variant === 'players') {
				const playlist = embed('playlist', 'https://plyr.fm/playlist/pls_abc', 'Late shifts');
				playlist.fallback = { title: 'Late shifts' };
				// The private pending sleeve must only appear after the real upload.
				const sleeve = doc.tasks.find((task) => task.node === 'preview-city');
				Object.assign(sleeve, { node: playlist.id, field: 'fallback.image' });
				grid.children = [video, track, album, playlist].map((node, i) =>
					place(node, [0, i * 4, 8, 4], [(i % 2) * 4, Math.floor(i / 2) * 3, 4, 3])
				);
			} else {
				grid.children = [
					place(photo('city'), [0, 0, 8, 5], [0, 0, 4, 4]),
					place(video, [0, 5, 4, 3], [4, 0, 4, 2]),
					place(track, [4, 5, 4, 3], [4, 2, 4, 2]),
					place(photo('fuji'), [0, 8, 3, 5], [0, 4, 3, 3]),
					place(album, [3, 8, 5, 5], [3, 4, 5, 3])
				];
			}
		}
		const kept = new Set(page.sections.flatMap((s) => (s.children ?? []).map((node) => node.id)));
		doc.tasks = doc.tasks.filter((task) => kept.has(task.node));
		return put.call(this, value, key);
	};
}

// Sample the starter map away from labels and the pin. Its saturated orange
// roads are absent from both the symbolic fallback and the page background.
async function checkWatercolor(bytes, left, top) {
	const rgb = await sharp(bytes)
		.extract({ left, top, width: 100, height: 100 })
		.removeAlpha()
		.raw()
		.toBuffer();
	let roads = 0;
	for (let i = 0; i < rgb.length; i += 3)
		if (rgb[i] > 220 && rgb[i + 1] > 115 && rgb[i + 1] < 180 && rgb[i + 2] < 112) roads++;
	expect(roads).toBeGreaterThan(100);
}

// The cyan sky in the playlist sleeve is absent from the pending record and the disc placeholder.
async function sleevePixels(bytes, left, top) {
	const rgb = await sharp(bytes)
		.extract({ left, top, width: 200, height: 160 })
		.removeAlpha()
		.raw()
		.toBuffer();
	let sky = 0;
	for (let i = 0; i < rgb.length; i += 3)
		if (rgb[i] < 60 && rgb[i + 1] > 80 && rgb[i + 2] > 180) sky++;
	return sky;
}

// The public and editor addresses may differ. Compare the composition above the address.
const composition = (png, height) =>
	sharp(png).extract({ left: 0, top: 0, width: 1080, height }).raw().toBuffer();
try {
	for (const [index, [choice, colorScheme, width, variant]] of examples.entries()) {
		if (process.env.ONLY && !process.env.ONLY.split(',').includes(String(index))) continue;
		const label = `${index}-${choice.split('&')[0]}-${colorScheme}-${width}`;
		const context = await browser.newContext({
			viewport: { width, height: 844 },
			colorScheme,
			isMobile: width === 390,
			hasTouch: width === 390,
			reducedMotion: 'reduce',
			serviceWorkers: 'block'
		});
		const problems = [];
		context.on('page', (p) => {
			p.on('pageerror', (e) => {
				console.error(e.message);
				problems.push(e.message);
			});
			p.on('console', (m) => {
				// The live YouTube card's poster is denied by CSP before it reaches the network.
				// Any actual external request still fails the route guard below.
				if (
					(variant === 'media-grid' || variant === 'players') &&
					m
						.text()
						.startsWith(
							"Loading the image 'https://i.ytimg.com/vi/WhWc3b3KhnY/hqdefault.jpg' violates the following Content Security Policy directive:"
						)
				)
					return;
				if (m.type() === 'error' && !m.text().includes('AJAXError: Offline publishing sandbox')) {
					console.error(m.text());
					problems.push(m.text());
				}
			});
		});
		await context.routeWebSocket(/.*/, (ws) => {
			problems.push(ws.url());
			ws.close();
		});
		await context.route(/^https?:/, (route) => {
			const req = route.request();
			const url = new URL(req.url());
			if (
				req.method() !== 'GET' ||
				url.origin !== origin ||
				!/^\/(?:$|assets\/|home\/|atmo\/|edit\/try$|mina\.example\/edit$|did:example:mina\/edit$|p\/mina\.example$)/.test(
					url.pathname
				)
			) {
				problems.push(req.url());
				return route.abort();
			}
			return route.continue();
		});
		const page = await context.newPage();
		page.setDefaultTimeout(12000);
		const button = (name, p = page) => p.getByRole('button', { name, exact: true });
		const shot = async (name, p = page) => {
			await p.evaluate(() => document.fonts.ready);
			await p.screenshot({
				path: join(out, `${label}-${name}.png`),
				animations: 'disabled',
				fullPage: name === 'page'
			});
		};
		const download = async (name, p = page) => {
			// The export itself allows six seconds for images, plus font loading and encoding.
			await expect(p.getByAltText('Story preview')).toBeVisible({ timeout: 12000 });
			const pending = p.waitForEvent('download');
			await p.getByRole('link', { name: 'Download story image' }).click();
			const file = await pending;
			const bytes = await readFile(await file.path());
			expect(bytes.toString('ascii', 1, 4)).toBe('PNG');
			expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1080, 1920]);
			await file.saveAs(join(out, `${label}-${name}.png`));
			return bytes;
		};
		try {
			const mediaVariant = [
				'rail',
				'framed',
				'masonry',
				'sparse',
				'media-grid',
				'players',
				'profile-gallery'
			].includes(variant);
			const grid = choice.startsWith('grid') && !mediaVariant;
			const darkDesign =
				variant === 'edited' ||
				(colorScheme === 'dark' &&
					(variant === 'framed' || variant === 'rail' || choice === 'music'));
			if (darkDesign) await page.emulateMedia({ colorScheme: 'light' });
			await page.goto(origin + '/?layout=' + choice);
			const checkMap = async (p) => {
				const map = p.locator('img[data-map-snapshot]');
				await expect(map).toHaveJSProperty('naturalWidth', 1152);
				await expect(p.locator('.maplibregl-canvas')).toHaveCount(0);
			};
			if (grid) await checkMap(page);
			if (variant === 'edited' || variant === 'mixed') await page.evaluate(changeStarter, variant);
			if (mediaVariant) await page.evaluate(mediaStarter, variant);
			if (choice === 'feed') await page.evaluate(feedStarter, variant);
			if (variant === 'buttons' || variant === 'contrast')
				await page.evaluate(splitStarter, variant);
			await page
				.getByRole('button', { name: /Start editing:/ })
				.first()
				.click();
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			if (grid) await checkMap(page);
			if (darkDesign) {
				await button('Design').click();
				const picker = page.getByRole('dialog', { name: 'Design' });
				const dark = button('Use dark colors');
				if (!(await dark.isVisible())) await button('Use light colors').click();
				await dark.click();
				if (variant === 'edited') {
					await picker.getByRole('button', { name: /^Customize/ }).click();
					await picker.getByRole('combobox', { name: 'Corners', exact: true }).selectOption('lg');
				}
				await button('Done').click();
				await page.emulateMedia({ colorScheme });
				await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			}
			if (variant === 'long') {
				await button('Site settings').click();
				await page
					.getByRole('dialog')
					.getByLabel('Site name', { exact: true })
					.fill('Mina’s extraordinary unbrokenword'.repeat(3));
				await button('Close dialog').click();
				await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			}
			await button('Publish').click();
			await button('Continue as @mina.example').click();
			const ready = page.getByRole('dialog', { name: 'Ready to publish?' });
			await expect(ready).toBeVisible();
			await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
			await expect(ready.getByAltText('Link preview')).toHaveJSProperty('naturalWidth', 1200, {
				timeout: 10000
			});
			await expect(ready.getByAltText('Link preview')).toHaveJSProperty('naturalHeight', 630);
			const src = await ready.getByAltText('Link preview').getAttribute('src');
			expect(src).toMatch(/^data:image\/jpeg;base64,/);
			const og = Buffer.from(src.split(',')[1], 'base64');
			await writeFile(join(out, label + '-og.jpg'), og);
			if (grid && !variant) await checkWatercolor(og, 838, 116);
			if (variant === 'players') expect(await sleevePixels(og, 850, 330)).toBe(0);
			await shot('first');
			if (width === 1280 && colorScheme === 'light' && !variant) {
				await page.emulateMedia({ colorScheme: 'dark' });
				await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
				await shot('switched');
				await page.emulateMedia({ colorScheme });
			}
			if (variant === 'custom') {
				await button('Site icon and link preview').click();
				const pending = page.waitForEvent('filechooser');
				await button('Choose Link preview').click();
				await (
					await pending
				).setFiles(fileURLToPath(new URL('../../static/home/preview/fuji.webp', import.meta.url)));
				await expect(button('Reset Link preview')).toBeVisible();
				await expect(ready.getByAltText('Link preview')).toHaveAttribute('src', /^blob:/);
				await shot('custom');
				await button('Reset Link preview').click();
				await expect(ready.getByAltText('Link preview')).toHaveJSProperty('naturalWidth', 1200);
				const second = page.waitForEvent('filechooser');
				await button('Choose Link preview').click();
				await (
					await second
				).setFiles(fileURLToPath(new URL('../../static/home/preview/fuji.webp', import.meta.url)));
				await expect(button('Reset Link preview')).toBeVisible();
			}
			await button('Publish', ready).click();
			await expect(page.getByRole('dialog', { name: 'Your site is live!' })).toBeVisible();
			const first = await download('story');
			if (grid && !variant) await checkWatercolor(first, 172, 1110);
			await shot('success');
			const [live] = await Promise.all([
				context.waitForEvent('page'),
				page.getByRole('link', { name: 'View website' }).click()
			]);
			await expect(live.locator('[data-atmo-site=stored]')).toBeVisible();
			if (grid) {
				await expect(live.locator('.grid-card')).toHaveCount(
					variant === 'edited' ? 7 : variant === 'mixed' ? 10 : 6
				);
				await checkMap(live);
				if (choice.includes('theme=Blueprint') && !variant) {
					await expect(live.locator('.grid-card .card').first()).toHaveCSS('border-radius', '0px');
					await expect(live.locator('.grid-card [data-action=filled]')).toHaveCSS(
						'border-radius',
						'0px'
					);
				}
				const drawing = live.locator('.grid-card img.object-contain[src^="blob:"]').first();
				await expect.poll(() => drawing.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
				if (variant === 'edited')
					await expect(live.getByText('Notes from the night train')).toBeVisible();
			}
			if (variant === 'rail') await expect(live.locator('[data-layout=carousel]')).toBeVisible();
			if (variant === 'text') await expect(live.getByText('Field notes')).toBeVisible();
			if (choice === 'carousel' && !mediaVariant) {
				await expect(live.locator('[data-story=split]')).toHaveCount(variant === 'buttons' ? 2 : 3);
				await expect(live.getByText(/Hidden panel|Displaced heading/)).toHaveCount(0);
				if (variant === 'buttons') await expect(live.locator('.story-action')).toHaveCount(2);
				if (variant === 'contrast') await expect(live.getByText(/Prints ship flat/)).toBeVisible();
			}
			if (variant === 'players' || variant === 'media-grid' || choice === 'music') {
				await expect(live.locator('.grid-card')).toHaveCount(
					variant === 'players' ? 4 : variant === 'media-grid' ? 5 : 3
				);
				await expect(live.locator('iframe')).toHaveCount(0);
			}
			await live.evaluate(async () => {
				await Promise.allSettled([...document.images].map((img) => img.decode()));
			});
			await shot('page', live);
			const sandbox = await live.locator('.sandbox').boundingBox();
			const share = button('Share', live);
			expect(sandbox.x + sandbox.width).toBeLessThan((await share.boundingBox()).x);
			await share.click();
			const published = await download('public', live);
			if (variant === 'players') {
				for (const png of [first, published])
					expect(await sleevePixels(png, 95, 1440)).toBeGreaterThan(1000);
			}
			if (
				grid ||
				mediaVariant ||
				choice === 'music' ||
				choice === 'gallery' ||
				choice === 'carousel' ||
				choice.startsWith('links') ||
				choice === 'feed'
			) {
				// With no static opening, the address sits higher, just below the identity.
				const height = variant === 'list' ? 1190 : 1300;
				expect(
					(await composition(published, height)).equals(await composition(first, height))
				).toBe(true);
			}
			await shot('public-share', live);
			await live.close();
			await page.bringToFront();
			await page.keyboard.press('Escape');
			await button('Site settings').click();
			if (variant === 'buttons') {
				const options = page.getByRole('radiogroup', { name: 'Link preview layout' });
				const auto = options.getByRole('radio', { name: 'Auto · Split' });
				await expect(auto).toHaveAttribute('aria-checked', 'true', { timeout: 12000 });
				await expect(options.getByRole('radio')).toHaveText([
					'Auto · Split',
					'Profile',
					'Bento',
					'Gallery',
					'Cover',
					'Editorial',
					'Links'
				]);
				const preview = page.getByRole('dialog').getByAltText('Link preview');
				const original = await preview.getAttribute('src');
				await expect(auto.locator('img')).toHaveAttribute('src', original);
				await options.scrollIntoViewIfNeeded();
				await shot('settings');
				await options.getByRole('radio', { name: 'Profile' }).click();
				await expect(preview).not.toHaveAttribute('src', original);
				await auto.click();
				await expect(preview).toHaveAttribute('src', original);
			}
			await page
				.getByRole('dialog')
				.getByLabel('Site name', { exact: true })
				.fill('PRIVATE DRAFT, NEVER SHARE THIS');
			await page
				.getByRole('dialog', { name: 'Site settings' })
				.getByRole('button', { name: 'Close dialog', exact: true })
				.click();
			await button('Account menu').click();
			await page.getByRole('menuitem', { name: 'Share website' }).click();
			const next = await download('account');
			expect(next.equals(first)).toBe(true);
			await shot('account-dialog');
			if (width === 1280 && colorScheme === 'light' && !variant && !choice.startsWith('links')) {
				await button('Close dialog').click();
				await page.evaluate(() => {
					window.createImageBitmap = async () => {
						throw Error('Missing media');
					};
					document.fonts.load = async () => {
						throw Error('Missing fonts');
					};
				});
				await button('Account menu').click();
				await page.getByRole('menuitem', { name: 'Share website' }).click();
				const fallback = await download('no-images');
				expect(fallback.equals(first)).toBe(false);
			}
			expect(problems).toEqual([]);
			console.log('verified', label);
		} catch (e) {
			await shot('error');
			console.error(problems);
			throw e;
		} finally {
			await context.close();
		}
	}
} finally {
	await browser.close();
}
