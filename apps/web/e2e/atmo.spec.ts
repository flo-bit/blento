/**
 * The page.atmo editor and write path (docs/phase-2.md, PRs 6 and 7), end to end on the test PDS:
 * a legacy site is edited and saved, `page.atmo.site/self` appears, the site renders from the new
 * records as it did from the legacy ones, a second save swaps on the first, a stale editor cannot
 * overwrite, and a save that fails midway leaves the site on its legacy records.
 *
 * One fixture account is on the allowlist (snowglobe.yml); its records are cleared before each
 * test. Every other account in this suite keeps the legacy editor.
 */
import type { Page } from '@playwright/test';
import { compare, snapshot } from '../scripts/parity-snapshot';
import { test, expect } from './fixtures';
import {
	atmoPerson,
	clearRecords,
	getBlob,
	getRecord,
	putRecord,
	records,
	signIn,
	uploadBlob,
	type BlobRef,
	type Person
} from './network';

const LEGACY = ['app.blento.card', 'app.blento.page', 'app.blento.section'];
const ATMO = ['page.atmo.site', 'page.atmo.page'];
const SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>';
const HOSTILE_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)"><script>alert(2)</script><circle cx="5" cy="5" r="4"/></svg>';
// A 1x1 PNG.
const PNG =
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const MP4 = new Uint8Array([
	0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0, 0x69, 0x73, 0x6f, 0x6d,
	0x69, 0x73, 0x6f, 0x32
]);

type Node = { id: string; [key: string]: unknown };

function cell(index: number) {
	return {
		page: 'blento.self',
		version: 2,
		x: (index % 4) * 2,
		y: Math.floor(index / 4) * 2,
		w: 2,
		h: 2,
		mobileX: (index % 2) * 4,
		mobileY: Math.floor(index / 2) * 4,
		mobileW: 4,
		mobileH: 4
	};
}

async function seed(person: Person, cards: Record<string, { cardType: string; cardData: object }>) {
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await putRecord(person, 'app.blento.page', 'blento.self', {
		name: 'Atmo editor test',
		description: 'A legacy page, about to be saved as page.atmo',
		preferences: { accentColor: 'teal', baseColor: 'zinc', profilePosition: 'top' }
	});
	let index = 0;
	for (const [rkey, card] of Object.entries(cards)) {
		await putRecord(person, 'app.blento.card', rkey, { ...card, ...cell(index++) });
	}
}

const legacyOf = async (person: Person) =>
	JSON.stringify(await Promise.all(LEGACY.map((collection) => records(person, collection))));

async function homePage(person: Person) {
	const site = await getRecord(person, 'page.atmo.site', 'self');
	if (!site) return undefined;
	const rkey = String(site.value.home).split('/').pop()!;
	const page = await getRecord(person, 'page.atmo.page', rkey);
	const grid = (page?.value.sections as Node[]).find((node) => node.id === 'grid');
	const nodes = Object.fromEntries(
		((grid?.children ?? []) as Node[]).map((node) => [node.id, node])
	);
	return { site, page: page!, rkey, nodes };
}

/** The public site in a tab of its own, as the renderer shows it. */
async function publicSnapshot(page: Page, person: Person, expected: 'converted' | 'stored') {
	const tab = await page.context().newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(error.message));
	await tab.setViewportSize({ width: 1440, height: 900 });
	await tab.goto(`/p/${person.handle}`, { waitUntil: 'load' });
	await expect(tab.locator('[data-atmo-site]')).toHaveAttribute('data-atmo-site', expected);
	await tab.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
	await tab.addStyleTag({
		content:
			'*,*::before,*::after{animation:none!important;transition:none!important}' +
			'video,canvas,iframe{visibility:hidden!important}'
	});
	const result = await snapshot(tab, errors);
	await tab.close();
	return result;
}

async function editText(page: Page, from: string, to: string) {
	await page.locator('[contenteditable=true]').filter({ hasText: from }).fill(to);
}

/** Saves: the page.atmo editor says "Saved" in its bar, the legacy one in a dialog. */
async function save(page: Page) {
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	const legacy = page.getByRole('heading', { name: 'Saved', exact: true });
	await expect(page.locator('[data-atmo-saved]').or(legacy)).toBeVisible({
		// Uploads and several writes: slow on a busy machine.
		timeout: 120_000
	});
	if (await legacy.isVisible()) await page.keyboard.press('Escape');
}

/** A click on a card selects it and opens its settings. */
async function select(page: Page, id: string) {
	await page.locator(`#${id}`).getByRole('button', { name: 'Select card' }).click();
}

test('a legacy site is edited, saved as page.atmo, renders the same, and saves again', async ({
	page
}) => {
	const person = await atmoPerson();
	const svg = await uploadBlob(person, new TextEncoder().encode(SVG), 'application/xml');
	const hostile = await uploadBlob(
		person,
		new TextEncoder().encode(HOSTILE_SVG),
		'application/xml'
	);
	const video = await uploadBlob(person, MP4, 'video/mp4');
	expect(svg.mimeType).toBe('application/xml');
	// A PDS only serves blobs that a record refers to; on Bluesky that record is the post.
	await putRecord(person, 'com.example.e2e.holder', 'video', { video });
	await seed(person, {
		'atmo-text': { cardType: 'text', cardData: { text: 'Original atmo text' } },
		'atmo-link': {
			cardType: 'link',
			cardData: {
				href: 'https://example.com/',
				title: 'A link with an icon',
				favicon: `data:image/png;base64,${PNG}`
			}
		},
		'atmo-bad-link': {
			cardType: 'link',
			cardData: { href: 'javascript:alert(document.domain)', title: 'A hostile link' }
		},
		'atmo-bad-icon': {
			cardType: 'link',
			cardData: {
				href: 'https://example.org/',
				title: 'A hostile icon',
				favicon: `data:image/svg+xml,${encodeURIComponent(HOSTILE_SVG)}`
			}
		},
		'atmo-draw': {
			cardType: 'draw',
			cardData: {
				strokesJson: JSON.stringify([
					{
						points: [
							[10, 10, 0.5],
							[40, 30, 0.5],
							[80, 20, 0.5]
						],
						size: 4
					}
				]),
				viewBox: '0 0 100 50'
			}
		},
		'atmo-svg': { cardType: 'image', cardData: { image: svg, alt: 'A circle' } },
		'atmo-bad-svg': { cardType: 'image', cardData: { image: hostile, alt: 'A hostile circle' } },
		'atmo-post': {
			cardType: 'blueskyPost',
			cardData: {
				uri: `at://${person.handle}/app.bsky.feed.post/3lzzzzzzzzz2a`,
				href: `https://bsky.app/profile/${person.handle}/post/3lzzzzzzzzz2a`
			}
		},
		'atmo-video': {
			cardType: 'blueskyMedia',
			cardData: {
				video: {
					playlist: `https://video.bsky.app/watch/${encodeURIComponent(person.did)}/${video.ref.$link}/playlist.m3u8`,
					alt: 'A clip'
				}
			}
		}
	});
	const legacy = await legacyOf(person);

	await signIn(page, person);
	// The allowlisted account gets the page.atmo editor, on records converted from legacy ones.
	await expect(page.locator('[data-atmo-editor]')).toHaveAttribute('data-atmo-editor', 'converted');
	const before = await publicSnapshot(page, person, 'converted');
	expect(Object.keys(before.cards).length).toBeGreaterThanOrEqual(8);

	await editText(page, 'Original atmo text', 'Edited in the atmo editor');
	await save(page);

	// --- The records ---------------------------------------------------------------------------
	const first = (await homePage(person))!;
	expect(first, 'page.atmo.site/self exists').toBeDefined();
	expect(first.site.value).toMatchObject({
		name: 'Atmo editor test',
		theme: { accent: { name: 'teal' }, base: { name: 'zinc' } }
	});
	const { nodes } = first;
	expect(nodes['atmo-text'].content).toMatchObject({ text: 'Edited in the atmo editor' });
	// Legacy records are never touched: blento.app keeps showing the site as it was.
	expect(await legacyOf(person)).toBe(legacy);

	// uploadImage: the data: icon is a blob now.
	const icon = (nodes['atmo-link'].content as { icon: { image: BlobRef } }).icon.image;
	expect(icon.mimeType).toMatch(/^image\/(png|webp|jpeg)$/);
	expect((await getBlob(person, icon.ref.$link)).status).toBe(200);
	// Hostile content: no script scheme anywhere, the SVG icon never became a blob.
	const stored = JSON.stringify([first.site.value, first.page.value]);
	expect(stored).not.toContain('javascript:');
	expect(nodes['atmo-bad-link'].content).toMatchObject({ $type: 'page.atmo.content#text' });
	expect(nodes['atmo-bad-icon'].content).not.toHaveProperty('icon');
	// uploadDrawing: served as SVG, under the CID the mapping computed.
	const drawing = (nodes['atmo-draw'].content as { image: BlobRef }).image;
	expect(drawing.mimeType).toBe('image/svg+xml');
	expect((await getBlob(person, drawing.ref.$link)).type).toBe('image/svg+xml');
	// reuploadBlob: a new CID with the image type; the old blob keeps its type.
	const image = (nodes['atmo-svg'].content as { image: BlobRef }).image;
	expect(image.ref.$link).not.toBe(svg.ref.$link);
	expect(image.mimeType).toBe('image/svg+xml');
	const served = await getBlob(person, image.ref.$link);
	expect(served.type).toBe('image/svg+xml');
	expect(served.text).toBe(`${SVG}\n`);
	// The hostile SVG was not re-typed: its card is the text placeholder.
	expect(nodes['atmo-bad-svg'].content).toEqual({
		$type: 'page.atmo.content#text',
		text: 'A hostile circle'
	});
	expect(stored).not.toContain(hostile.ref.$link);
	// resolveHandle: the handle became the DID.
	expect(nodes['atmo-post'].content).toMatchObject({
		uri: `at://${person.did}/app.bsky.feed.post/3lzzzzzzzzz2a`
	});
	// copyVideo: the owner's video is a video card.
	expect(nodes['atmo-video'].content).toMatchObject({
		$type: 'page.atmo.card#video',
		video: { ref: video.ref }
	});

	// --- The rendered site ---------------------------------------------------------------------
	const after = await publicSnapshot(page, person, 'stored');
	const differences = compare(before, after);
	const expected = [
		// The edit.
		/^card atmo-text: text "Original atmo text" → "Edited in the atmo editor"$/,
		// Media that the write step stored: shown by the image and video cards now.
		/^card atmo-(svg|video|draw):/,
		// The hostile SVGs are gone: a text placeholder, and a link without its icon.
		/^card atmo-bad-svg: text "" → "A hostile circle"$/,
		/^card atmo-bad-icon: .* \[5\] tag: img → svg/,
		// The stored icon comes from the image CDN, which this test network does not have: the
		// card shows its stand-in icon here.
		/^card atmo-link: .* \[5\] tag: img → svg/,
		/^height:/
	];
	const unexpected = differences.filter((line) => !expected.some((pattern) => pattern.test(line)));
	expect(unexpected, `all differences:\n${differences.join('\n')}`).toEqual([]);
	for (const id of ['atmo-bad-link', 'atmo-bad-icon', 'atmo-post']) {
		expect(after.cards[id].rect).toEqual(before.cards[id].rect);
	}
	expect(Object.keys(after.cards).sort()).toEqual(Object.keys(before.cards).sort());

	// --- A second save -------------------------------------------------------------------------
	await page.reload();
	await expect(page.locator('[data-atmo-editor]')).toHaveAttribute('data-atmo-editor', 'stored');
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
	await editText(page, 'Edited in the atmo editor', 'Edited twice');
	await save(page);
	const second = (await homePage(person))!;
	expect(second.nodes['atmo-text'].content).toMatchObject({ text: 'Edited twice' });
	expect(second.page.cid).not.toBe(first.page.cid);
	// Only the page changed, so only the page was written.
	expect(second.site.cid).toBe(first.site.cid);
	// Everything the first save stored is still there, untouched by the second.
	expect(second.nodes['atmo-svg']).toEqual(first.nodes['atmo-svg']);
	expect(await legacyOf(person)).toBe(legacy);

	// --- A stale editor cannot overwrite (swapRecord) --------------------------------------------
	await putRecord(person, 'page.atmo.page', second.rkey, {
		...second.page.value,
		title: 'Changed in another tab'
	});
	await editText(page, 'Edited twice', 'From the stale editor');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText(/changed somewhere else/i).first()).toBeVisible();
	expect((await homePage(person))!.page.value).toMatchObject({ title: 'Changed in another tab' });
	// The toast offers the way on: Reload loads what is stored, without a leave-page prompt.
	page.on('dialog', (dialog) => {
		throw new Error(`Unexpected dialog: ${dialog.message()}`);
	});
	await page.getByRole('button', { name: 'Reload', exact: true }).click();
	await expect(page.getByText('Edited twice', { exact: true })).toBeVisible();
	await expect(page.getByText('From the stale editor', { exact: true })).toHaveCount(0);
});

test('the free address is claimed from the Domain tab and stored as site.canonicalUrl', async ({
	page
}) => {
	const person = await atmoPerson();
	await seed(person, {
		'atmo-text': { cardType: 'text', cardData: { text: 'A page with an address' } }
	});
	const legacy = await legacyOf(person);
	// The claim's API and database are covered by unit tests; here only what the editor does.
	let claimed: string | undefined;
	await page.route('**/api/subdomain**', async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() === 'POST') {
			claimed = JSON.parse(request.postData() ?? '{}').name;
			return route.fulfill({ json: { name: claimed, url: `https://${claimed}.atmo.page` } });
		}
		if (request.method() === 'DELETE') {
			const previous = claimed;
			claimed = undefined;
			return route.fulfill({ json: { previous } });
		}
		if (url.searchParams.has('name')) return route.fulfill({ json: { available: true } });
		return route.fulfill({ json: { name: claimed ?? null, url: null } });
	});
	await signIn(page, person);
	await editText(page, 'A page with an address', 'Stored once');
	await save(page);
	const before = (await homePage(person))!;
	expect(before.site.value.canonicalUrl).toBeUndefined();

	await page.getByRole('button', { name: 'Open settings' }).click();
	await page.getByRole('tab', { name: 'Domain' }).click();
	// Only the free address: custom domains are bound through the legacy page record.
	await expect(page.getByText('Custom domain')).toHaveCount(0);
	await page.getByRole('textbox', { name: 'Subdomain' }).fill('atmoeditor-test');
	await page.getByRole('button', { name: 'Claim', exact: true }).click();
	await expect(page.getByText('atmoeditor-test.atmo.page', { exact: true })).toBeVisible();
	await expect(page.getByText(/Save your page to store the new address/)).toBeVisible();
	await page.getByRole('button', { name: 'Close settings' }).click();
	// Nothing is written until the save; then only site/self changes.
	expect((await homePage(person))!.site.cid).toBe(before.site.cid);
	await save(page);
	const after = (await homePage(person))!;
	expect(after.site.value.canonicalUrl).toBe('https://atmoeditor-test.atmo.page');
	expect(after.page.cid).toBe(before.page.cid);
	expect(await legacyOf(person)).toBe(legacy);

	// Removing it removes canonicalUrl with the next save.
	await page.getByRole('button', { name: 'Open settings' }).click();
	await page.getByRole('tab', { name: 'Domain' }).click();
	await page.getByRole('button', { name: 'Remove', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Claim', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Close settings' }).click();
	await save(page);
	expect((await homePage(person))!.site.value.canonicalUrl).toBeUndefined();
	expect(await legacyOf(person)).toBe(legacy);
});

test('a save that fails before site/self leaves the site on legacy; a repeat completes it', async ({
	page
}) => {
	const person = await atmoPerson();
	await seed(person, {
		'atmo-text': { cardType: 'text', cardData: { text: 'Still the legacy text' } },
		'atmo-draw': { cardType: 'draw', cardData: { strokesJson: '[]', viewBox: '0 0 100 100' } }
	});
	const legacy = await legacyOf(person);
	await signIn(page, person);
	await editText(page, 'Still the legacy text', 'Saved on the second try');

	// The page is written, then the write of site/self fails.
	let failed = 0;
	await page.route('**/remote/**', async (route) => {
		// A remote command's argument travels base64-encoded.
		const body = JSON.parse(route.request().postData() || '{}').payload ?? '';
		const payload = Buffer.from(String(body), 'base64').toString('utf8');
		// Only the write of site/self (it carries a record), not the check before the pages.
		if (payload.includes('"page.atmo.site"') && payload.includes('"record"')) {
			failed++;
			return route.fulfill({ status: 500, body: 'Internal Error' });
		}
		return route.fallback();
	});
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect.poll(() => failed).toBe(1);
	// The error is a toast; the page stays unsaved.
	await expect(page.locator('[data-sonner-toast]').first()).toBeVisible();
	await expect(page.locator('[data-atmo-saved]')).toHaveCount(0);
	expect(await getRecord(person, 'page.atmo.site', 'self')).toBeUndefined();
	const left = await records(person, 'page.atmo.page');
	expect(left).toHaveLength(1);
	expect(await legacyOf(person)).toBe(legacy);
	// Not migrated: the public site still comes from the legacy records.
	const tab = await page.context().newPage();
	await tab.goto(`/p/${person.handle}`);
	await expect(tab.locator('[data-atmo-site]')).toHaveAttribute('data-atmo-site', 'converted');
	await expect(tab.getByText('Still the legacy text', { exact: true })).toBeVisible();
	await tab.close();

	await page.unroute('**/remote/**');
	await save(page);
	const home = (await homePage(person))!;
	expect(home.nodes['atmo-text'].content).toMatchObject({ text: 'Saved on the second try' });
	// The same page key, overwritten.
	expect(await records(person, 'page.atmo.page')).toHaveLength(1);
	expect(home.page.uri).toBe(left[0].uri);
	const again = await page.context().newPage();
	await again.goto(`/p/${person.handle}`);
	await expect(again.locator('[data-atmo-site]')).toHaveAttribute('data-atmo-site', 'stored');
	await expect(again.getByText('Saved on the second try', { exact: true })).toBeVisible();
	await again.close();
	expect(await legacyOf(person)).toBe(legacy);
});

test('grid editing and card settings write node fields; unknown nodes and sections stay as stored', async ({
	page
}) => {
	const person = await atmoPerson();
	await clearRecords(person, [...LEGACY, ...ATMO]);
	const site = `at://${person.did}/page.atmo.site/self`;
	const rkey = '3lzzzzzzzzz22';
	const at = (x: number, y: number, extra: object = {}) => ({
		$type: 'page.atmo.placement#gridCell',
		default: { x: (x % 4) * 2, y: y * 2 + Math.floor(x / 4) * 4, width: 4, height: 4 },
		wide: { x, y, width: 2, height: 2 },
		...extra
	});
	const text = (id: string, value: string, placement: object) => ({
		id,
		kind: 'leaf',
		content: { $type: 'page.atmo.content#text', text: value, format: 'markdown' },
		placement
	});
	// Content this editor does not know: once with a fallback (shown as a link), once without.
	const widget = {
		id: 'widget',
		kind: 'leaf',
		content: { $type: 'com.example.widget', settings: { speed: 3, tags: ['a', 'b'] } },
		fallback: { title: 'A foreign widget', uri: 'https://example.com/widget' },
		futureField: 'kept',
		placement: at(6, 0, { futureCell: true })
	};
	const mystery = {
		id: 'mystery',
		kind: 'leaf',
		content: { $type: 'com.example.mystery', payload: 'x' },
		placement: at(0, 2)
	};
	const carousel = {
		id: 'carousel',
		kind: 'container',
		label: 'Slides',
		layout: { $type: 'com.example.layout#carousel', speed: 3 },
		children: [
			{ id: 'slide', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'A slide' } }
		]
	};
	await putRecord(person, 'page.atmo.page', rkey, {
		site,
		path: '/',
		preset: 'bento',
		sections: [
			{
				id: 'grid',
				kind: 'container',
				preset: 'grid',
				layout: {
					$type: 'page.atmo.layout#grid',
					default: { columns: 8 },
					wide: { columns: 8 },
					rows: 'square'
				},
				children: [
					text('first', 'First card', at(0, 0)),
					text('second', 'Second card', at(2, 0)),
					{
						id: 'link',
						kind: 'leaf',
						content: {
							$type: 'page.atmo.content#link',
							uri: 'https://example.com/',
							title: 'A link',
							rel: 'me'
						},
						placement: at(4, 0)
					},
					widget,
					mystery,
					text('doomed', 'To be deleted', at(2, 2)),
					{
						id: 'clock',
						kind: 'leaf',
						content: { $type: 'page.atmo.card#clock', timezone: 'Europe/Berlin' },
						placement: at(4, 2)
					}
				]
			},
			carousel
		]
	});
	await putRecord(person, 'page.atmo.site', 'self', {
		home: `at://${person.did}/page.atmo.page/${rkey}`,
		name: 'Stored site'
	});
	const siteCid = (await getRecord(person, 'page.atmo.site', 'self'))!.cid;

	await signIn(page, person);
	await expect(page.locator('[data-atmo-editor]')).toHaveAttribute('data-atmo-editor', 'stored');
	// The unknown section is shown, read-only; the unknown cards are shown in the grid.
	await expect(page.locator('[data-atmo-readonly=carousel]')).toContainText('A slide');
	await expect(page.locator('#widget')).toContainText('A foreign widget');
	await expect(page.locator('#mystery')).toContainText('Unsupported content');

	// The text editors mount in the browser: from here on the page reacts to clicks.
	await expect(page.locator('#first [contenteditable=true]')).toBeVisible();

	// One click on a card opens its settings: size and colour.
	const panel = page.getByRole('complementary', { name: 'Card settings' });
	await select(page, 'first');
	await panel.getByRole('button', { name: 'Wide', exact: true }).click();
	await panel.getByRole('button', { name: 'Accent', exact: true }).click();
	await panel.getByRole('button', { name: 'Close card settings' }).click();
	// A card's own setting, and a caption, from the settings panel.
	await select(page, 'link');
	await panel.getByPlaceholder('Link title').fill('A renamed link');
	// Another card's settings, straight from the open panel.
	await select(page, 'clock');
	await panel.getByPlaceholder('Shown on the card').fill('Berlin time');
	await panel.getByRole('button', { name: 'Close card settings' }).click();
	// An unknown card has no settings, but it can be selected.
	await select(page, 'widget');
	await expect(panel).not.toBeInViewport();
	await page.keyboard.press('Escape');
	// Delete.
	await page.locator('#doomed').hover();
	await page.locator('#doomed').getByRole('button', { name: 'Delete card' }).click();
	await expect(page.locator('#doomed')).toHaveCount(0);
	// Drag the second card down, below everything.
	const second = (await page.locator('#second').boundingBox())!;
	const mystery_ = (await page.locator('#mystery').boundingBox())!;
	await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2);
	await page.mouse.down();
	await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2 + 30, {
		steps: 4
	});
	await page.mouse.move(
		mystery_.x + mystery_.width / 2,
		mystery_.y + mystery_.height + second.height,
		{ steps: 12 }
	);
	await page.mouse.up();
	// A new card, by pasting a link.
	await page.route('**/api/links**', (route) =>
		route.fulfill({ json: { title: 'Pasted', description: '', images: [], favicons: [] } })
	);
	await page.evaluate(() => {
		const data = new DataTransfer();
		data.setData('text/plain', 'https://example.net/pasted');
		document.body.dispatchEvent(
			new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
		);
	});
	await expect(page.getByText('example.net').first()).toBeVisible();

	await save(page);

	const stored = (await getRecord(person, 'page.atmo.page', rkey))!;
	const sections = stored.value.sections as Node[];
	const nodes = Object.fromEntries((sections[0].children as Node[]).map((node) => [node.id, node]));
	// Size and colour of the first card; its content as it was.
	expect(nodes.first).toMatchObject({
		content: { $type: 'page.atmo.content#text', text: 'First card', format: 'markdown' },
		placement: { wide: { x: 0, y: 0, width: 4, height: 2 } },
		style: { surface: 'accent' }
	});
	// The new title, next to the field this editor does not know.
	expect(nodes.link.content).toEqual({
		$type: 'page.atmo.content#link',
		uri: 'https://example.com/',
		title: 'A renamed link',
		rel: 'me'
	});
	expect(nodes.clock).toMatchObject({
		label: 'Berlin time',
		content: { $type: 'page.atmo.card#clock', timezone: 'Europe/Berlin' }
	});
	expect(nodes.doomed).toBeUndefined();
	// Dragged: no longer in the first row.
	expect((nodes.second.placement as { wide: { y: number } }).wide.y).toBeGreaterThan(0);
	expect(nodes.second.content).toMatchObject({ text: 'Second card' });
	// The pasted link is a new node.
	const added = Object.values(nodes).find(
		(node) => (node.content as { uri?: string }).uri === 'https://example.net/pasted'
	);
	expect(added, 'the pasted link').toBeDefined();
	// Unknown nodes: everything but the cell is as stored, and the cell keeps what it carried.
	for (const original of [widget, mystery]) {
		const { placement, ...rest } = nodes[original.id];
		const { placement: before, ...expected } = original;
		expect(rest).toEqual(expected);
		expect(placement).toMatchObject({ $type: 'page.atmo.placement#gridCell' });
		if ('futureCell' in before) expect(placement).toMatchObject({ futureCell: true });
	}
	// The unknown section, and the site record, were not touched.
	expect(sections[1]).toEqual(carousel);
	expect((await getRecord(person, 'page.atmo.site', 'self'))!.cid).toBe(siteCid);

	// And the public page shows it.
	const tab = await page.context().newPage();
	await tab.goto(`/p/${person.handle}`);
	await expect(tab.locator('[data-atmo-site]')).toHaveAttribute('data-atmo-site', 'stored');
	await expect(tab.getByText('A renamed link', { exact: true })).toBeVisible();
	await expect(tab.getByText('Berlin time', { exact: true })).toBeVisible();
	await expect(tab.getByText('To be deleted', { exact: true })).toHaveCount(0);
	await tab.close();

	// --- Delete and Undo: the card is back, at its place in the record ---------------------------
	const order = (sections[0].children as Node[]).map((node) => node.id);
	await select(page, 'clock');
	await page
		.getByRole('complementary', { name: 'Card settings' })
		.getByRole('button', { name: 'Delete card' })
		.click();
	await expect(page.locator('#clock')).toHaveCount(0);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(page.locator('#clock')).toBeVisible();

	// --- An edit made while the save is writing is not lost ------------------------------------
	await select(page, 'link');
	await panel.getByPlaceholder('Link title').fill('Edit one');
	// The page's write waits until the edit below is made.
	let release!: () => void;
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/remote/**', async (route) => {
		const body = JSON.parse(route.request().postData() || '{}').payload ?? '';
		const payload = Buffer.from(String(body), 'base64').toString('utf8');
		if (payload.includes('"page.atmo.page"') && payload.includes('"record"')) await held;
		return route.fallback();
	});
	await page.keyboard.press('ControlOrMeta+s');
	// Everything is still while it writes: the open panel takes no input.
	await expect(page.getByRole('button', { name: 'Saving…' })).toBeVisible();
	await panel
		.getByPlaceholder('Link title')
		.fill('Typed during save', { timeout: 1500 })
		.catch(() => {});
	release();
	await expect(page.locator('[data-atmo-saved]')).toBeVisible({ timeout: 60_000 });
	await page.unroute('**/remote/**');
	const during = (await getRecord(person, 'page.atmo.page', rkey))!;
	const linkOf = (record: typeof during) =>
		((record.value.sections as Node[])[0].children as Node[]).find((node) => node.id === 'link')!;
	expect(linkOf(during).content).toMatchObject({ title: 'Edit one' });
	expect(((during.value.sections as Node[])[0].children as Node[]).map((node) => node.id)).toEqual(
		order
	);
	// Nothing was typed into the panel meanwhile; an edit after the save is a new change.
	await expect(panel.getByPlaceholder('Link title')).toHaveValue('Edit one');
	await panel.getByPlaceholder('Link title').fill('Edit two');
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
	await save(page);
	expect(linkOf((await getRecord(person, 'page.atmo.page', rkey))!).content).toMatchObject({
		title: 'Edit two'
	});
});

test('cards that used to be read-only are edited in place: Germ, placeholder text, a plain embed, a list', async ({
	page
}) => {
	const person = await atmoPerson();
	await clearRecords(person, [...LEGACY, ...ATMO]);
	const site = `at://${person.did}/page.atmo.site/self`;
	const rkey = '3lzzzzzzzzz23';
	const at = (x: number) => ({
		$type: 'page.atmo.placement#gridCell',
		default: { x: (x % 4) * 2, y: Math.floor(x / 4) * 4, width: 4, height: 4 },
		wide: { x, y: 0, width: 2, height: 2 }
	});
	const germ = {
		id: 'germ',
		kind: 'leaf',
		content: {
			$type: 'page.atmo.content#link',
			uri: `https://landing.ger.mx/newUser/web#${person.did}`,
			title: 'Message me'
		},
		presentation: { $type: 'page.atmo.presentation#icon', platform: 'germ' },
		placement: at(0)
	};
	// What the migration keeps of a card it could not map: plain text without a format.
	const placeholder = {
		id: 'placeholder',
		kind: 'leaf',
		content: { $type: 'page.atmo.content#text', text: 'youtubeVideo' },
		style: { surface: 'transparent' },
		placement: at(2)
	};
	const embed = {
		id: 'embed',
		kind: 'leaf',
		content: { $type: 'page.atmo.content#embed', uri: 'https://example.org/widget' },
		placement: at(4)
	};
	const list = {
		id: 'list',
		kind: 'container',
		preset: 'list',
		layout: { $type: 'page.atmo.layout#flow' },
		inputs: [
			{
				name: 'main',
				source: {
					$type: 'page.atmo.source#repoRecords',
					collection: 'site.standard.document',
					limit: 5
				}
			}
		],
		generatedChildren: {
			input: 'main',
			binding: { $type: 'page.atmo.binding#documents' },
			maxItems: 3
		},
		placement: at(6)
	};
	await putRecord(person, 'page.atmo.page', rkey, {
		site,
		path: '/',
		preset: 'bento',
		sections: [
			{
				id: 'grid',
				kind: 'container',
				preset: 'grid',
				layout: {
					$type: 'page.atmo.layout#grid',
					default: { columns: 8 },
					wide: { columns: 8 },
					rows: 'square'
				},
				children: [germ, placeholder, embed, list]
			}
		]
	});
	await putRecord(person, 'page.atmo.site', 'self', {
		home: `at://${person.did}/page.atmo.page/${rkey}`
	});

	await signIn(page, person);
	await expect(page.locator('[data-atmo-editor]')).toHaveAttribute('data-atmo-editor', 'stored');
	await expect(page.locator('#placeholder [contenteditable=true]')).toBeVisible();
	const panel = page.getByRole('complementary', { name: 'Card settings' });
	const settings = async (id: string) => {
		await select(page, id);
		await expect(panel).toBeInViewport();
	};
	const close = () => panel.getByRole('button', { name: 'Close card settings' }).click();

	// Germ: its caption is the link's title.
	await settings('germ');
	await panel.getByPlaceholder('Shown on the card').fill('Say hi on Germ');
	await close();
	// The placeholder: typed into like any text card.
	await editText(page, 'youtubeVideo', 'My video is coming soon');
	// The embed without a provider: shown and edited as a link card.
	await settings('embed');
	await panel.getByPlaceholder('Link title').fill('A widget');
	await close();
	// The list: drawn as the page draws it, with a caption and a colour.
	await settings('list');
	await panel.getByPlaceholder('Shown on the card').fill('Writing');
	await panel.getByRole('button', { name: 'Accent', exact: true }).click();
	await close();

	await save(page);

	const { nodes } = (await homePage(person))!;
	expect(nodes.germ).toEqual({
		...germ,
		content: { ...germ.content, title: 'Say hi on Germ' }
	});
	expect(nodes.placeholder).toEqual({
		...placeholder,
		content: { ...placeholder.content, text: 'My video is coming soon' }
	});
	expect(nodes.embed).toEqual({ ...embed, content: { ...embed.content, title: 'A widget' } });
	expect(nodes.list).toEqual({ ...list, label: 'Writing', style: { surface: 'accent' } });

	const tab = await page.context().newPage();
	await tab.goto(`/p/${person.handle}`);
	await expect(tab.locator('[data-atmo-site]')).toHaveAttribute('data-atmo-site', 'stored');
	await expect(tab.getByText('My video is coming soon', { exact: true })).toBeVisible();
	await expect(tab.getByText('Writing', { exact: true })).toBeVisible();
	await tab.close();
});

test('an account without any site saves its first page as page.atmo', async ({ page }) => {
	const person = await atmoPerson();
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await signIn(page, person);
	// Asked once what the first page is.
	const choice = page.locator('[data-atmo-first-page][data-ready]');
	await expect(choice).toBeVisible({ timeout: 120_000 });
	await choice.getByRole('button', { name: /^Bento/ }).click();
	await page
		.locator('[data-atmo-first-look][data-ready]')
		.getByRole('button', { name: 'Skip' })
		.click();
	await expect(page.locator('[data-atmo-editor]')).toHaveAttribute('data-atmo-editor', 'converted');
	const name = page.locator('[contenteditable=true]').first();
	await expect(name).toBeVisible();
	await name.fill('A brand new site');
	await page.route('**/api/links**', (route) =>
		route.fulfill({ json: { title: 'Pasted', description: '', images: [], favicons: [] } })
	);
	await page.evaluate(() => {
		// A paste while typing belongs to the text field.
		(document.activeElement as HTMLElement | null)?.blur();
		const data = new DataTransfer();
		data.setData('text/plain', 'https://example.net/first');
		document.body.dispatchEvent(
			new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
		);
	});
	await expect(page.getByText('example.net').first()).toBeVisible();
	await save(page);

	const home = (await homePage(person))!;
	expect(home.site.value).toMatchObject({ name: 'A brand new site' });
	expect(home.page.value).toMatchObject({ path: '/', preset: 'bento' });
	expect(Object.values(home.nodes).map((node) => (node.content as { uri?: string }).uri)).toEqual([
		'https://example.net/first'
	]);
	// Nothing legacy was written for it.
	for (const collection of LEGACY) expect(await records(person, collection)).toEqual([]);
});

test('the legacy editor says so on a site already stored as page.atmo', async ({
	page,
	person
}) => {
	await signIn(page, person);
	await expect(page.locator('[data-atmo-editor]')).toHaveCount(0);
	await expect(page.locator('[data-stored-atmo-site]')).toHaveCount(0);
	// A site record (written by the new editor at some point, then the account left the list).
	await putRecord(person, 'page.atmo.page', '3lnoticenotic', {
		site: `at://${person.did}/page.atmo.site/self`,
		path: '/',
		preset: 'bento',
		sections: []
	});
	await putRecord(person, 'page.atmo.site', 'self', {
		home: `at://${person.did}/page.atmo.page/3lnoticenotic`
	});
	await page.reload();
	await expect(page.locator('[data-stored-atmo-site]')).toBeVisible();
	await expect(page.locator('[data-stored-atmo-site]')).toContainText('new format');
});

test('an account that is not on the allowlist keeps the legacy editor and legacy saves', async ({
	page,
	person
}) => {
	await signIn(page, person);
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
	await expect(page.locator('[data-atmo-editor]')).toHaveCount(0);
	await editText(page, 'Original browser text', 'Legacy save');
	await save(page);
	expect(await records(person, 'page.atmo.site')).toEqual([]);
	expect(await records(person, 'page.atmo.page')).toEqual([]);
	await expect
		.poll(async () => JSON.stringify(await records(person, 'app.blento.card')))
		.toContain('Legacy save');
});
