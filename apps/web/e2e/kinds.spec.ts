/**
 * The Links and Sections editor (docs/phase-2.md, PR 8), end to end on the test PDS: per kind of
 * page, a page is created or opened, edited, saved, reloaded, and the public page renders from
 * `page.atmo` as edited. Unknown sections and nodes come back as stored.
 *
 * One fixture account (`atmokinds` in snowglobe.yml) on the allowlist; its records are cleared
 * before each test.
 */
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { atmoPerson, clearRecords, getRecord, putRecord, signIn, type Person } from './network';

const LEGACY = ['app.blento.card', 'app.blento.page', 'app.blento.section'];
const ATMO = ['page.atmo.site', 'page.atmo.page'];
type Node = { id: string; [key: string]: unknown };

/** Signed in, on the editor, and hydrated. */
async function open(page: Page, person: Person) {
	await signIn(page, person);
	await expect(page.locator('[data-atmo-editor][data-ready]')).toBeVisible({ timeout: 120_000 });
}

/** Signed in on an account with nothing stored: the editor asks what the first page is. */
async function start(page: Page, person: Person, kind: string) {
	await signIn(page, person);
	const choice = page.locator('[data-atmo-first-page][data-ready]');
	await expect(choice).toBeVisible({ timeout: 120_000 });
	await expect(page.locator('[data-atmo-editor]')).toHaveCount(0);
	await choice.getByRole('button', { name: new RegExp(`^${kind}`) }).click();
	// Then the look, which is optional.
	const look = page.locator('[data-atmo-first-look][data-ready]');
	await expect(look).toBeVisible();
	await look.getByRole('button', { name: 'Skip' }).click();
	await expect(page.locator('[data-atmo-editor][data-ready]')).toBeVisible({ timeout: 120_000 });
}

async function save(page: Page) {
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.locator('[data-atmo-saved]')).toBeVisible({ timeout: 30_000 });
}

async function home(person: Person) {
	const site = await getRecord(person, 'page.atmo.site', 'self');
	const rkey = String(site!.value.home).split('/').pop()!;
	const record = (await getRecord(person, 'page.atmo.page', rkey))!;
	return { site: site!, rkey, page: record, sections: record.value.sections as Node[] };
}

/** The public site in a tab of its own. */
async function published(page: Page, person: Person) {
	const tab = await page.context().newPage();
	await tab.goto(`/p/${person.handle}`);
	await expect(tab.locator('[data-atmo-site]')).toHaveAttribute('data-atmo-site', 'stored');
	return tab;
}

/** No title lookups leave the test network. */
async function stubPreviews(page: Page) {
	await page.route('**/api/links**', (route) =>
		route.fulfill({ json: { title: '', description: '', images: [], favicons: [] } })
	);
}

async function stored(person: Person, sections: Node[], preset: string) {
	const rkey = '3lkindskinds2';
	await putRecord(person, 'page.atmo.page', rkey, {
		site: `at://${person.did}/page.atmo.site/self`,
		path: '/',
		preset,
		sections
	});
	await putRecord(person, 'page.atmo.site', 'self', {
		home: `at://${person.did}/page.atmo.page/${rkey}`,
		name: 'Kinds test'
	});
}

const profile = {
	id: 'profile',
	kind: 'leaf',
	preset: 'profile',
	content: { $type: 'page.atmo.content#profile' },
	presentation: { $type: 'page.atmo.presentation#profile', position: 'top' }
};

test('a new Links page: add, edit, reorder by keyboard and drag, delete, save, reload', async ({
	page
}) => {
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await start(page, person, 'Links');
	await stubPreviews(page);
	await expect(page.locator('[data-atmo-editor]')).toHaveAttribute('data-atmo-editor', 'converted');
	// No way to change what the page is.
	await expect(page.getByRole('radiogroup', { name: 'Page kind' })).toHaveCount(0);

	// The page has no column yet: the first link makes one.
	const add = page.getByRole('textbox', { name: 'Add a link' });
	await add.fill('example.com/shop');
	await add.press('Enter');
	const column = page.locator('[data-section-editor=links]');
	await expect(column).toBeVisible();
	const field = column.getByRole('textbox', { name: 'Add a link' });
	for (const link of [
		'https://example.com/newsletter',
		'https://example.com/about',
		'https://bsky.app/profile/alice.test',
		'https://github.com/alice'
	]) {
		await field.fill(link);
		await field.press('Enter');
	}
	// A pasted link joins the column too.
	await page.locator('body').click({ position: { x: 5, y: 300 } });
	await page.evaluate(() => {
		const data = new DataTransfer();
		data.setData('text/plain', 'https://example.org/pasted');
		document.body.dispatchEvent(
			new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
		);
	});
	await expect(column.locator('[data-link]')).toHaveCount(6);
	// Profiles on known platforms became icons.
	await expect(column.getByRole('button', { name: /^github\.com\/alice:/ })).toBeVisible();

	// Edit: a title and a look.
	await column.getByRole('button', { name: 'Edit example.com/shop' }).click();
	await column.getByRole('textbox', { name: 'Title' }).fill('My shop');
	await column.getByRole('radio', { name: 'Card' }).click();
	await column.getByRole('textbox', { name: 'Description' }).fill('Prints and posters');
	await column.getByRole('button', { name: 'Edit My shop' }).click();

	// Reorder with the keyboard: the about link to the top.
	const about = column.getByRole('button', { name: 'Move example.com/about' });
	await about.focus();
	await page.keyboard.press('Home');
	// Reorder by dragging: the newsletter below the shop... dragged to the bottom of the column.
	const handle = column.getByRole('button', { name: 'Move example.com/newsletter' });
	const from = (await handle.boundingBox())!;
	const last = (await column
		.getByRole('button', { name: 'Move example.org/pasted' })
		.boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(from.x + from.width / 2, last.y + last.height + 20, { steps: 12 });
	await page.mouse.up();
	// Delete one.
	await column.locator('[data-link]').filter({ hasText: 'example.org/pasted' }).hover();
	await column.getByRole('button', { name: 'Delete example.org/pasted' }).click();

	await save(page);

	const { page: record, sections } = await home(person);
	expect(record.value.preset).toBe('links');
	const links = sections.find((node) => node.preset === 'links')!;
	const children = links.children as Node[];
	const uris = children.map(
		(node) => (node.content as { uri?: string } | undefined)?.uri ?? node.id
	);
	expect(uris).toEqual([
		'https://example.com/about',
		'https://example.com/shop',
		'https://example.com/newsletter',
		children.at(-1)!.id
	]);
	const shop = children[1];
	expect(shop.content).toMatchObject({ title: 'My shop', description: 'Prints and posters' });
	expect(shop).not.toHaveProperty('presentation');
	expect(children[0].presentation).toEqual({ $type: 'page.atmo.presentation#button' });
	const icons = children.at(-1)!;
	expect(icons.layout).toMatchObject({ $type: 'page.atmo.layout#flow', direction: 'horizontal' });
	expect((icons.children as Node[]).map((node) => node.presentation)).toEqual([
		{ $type: 'page.atmo.presentation#icon', platform: 'bluesky' },
		{ $type: 'page.atmo.presentation#icon', platform: 'github' }
	]);

	// Reload: the editor shows what was stored.
	await page.reload();
	await expect(page.locator('[data-atmo-editor][data-ready]')).toBeVisible({ timeout: 120_000 });
	await expect(page.locator('[data-atmo-editor]')).toHaveAttribute('data-atmo-editor', 'stored');
	await expect(page.locator('[data-atmo-first-page]')).toHaveCount(0);
	await expect(page.locator('[data-section-editor=links] [data-link]').first()).toContainText(
		'example.com/about'
	);
	await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

	// The public page renders from page.atmo, in the new order.
	const tab = await published(page, person);
	const texts = await tab.locator('main a, a').allInnerTexts();
	const order = ['example.com/about', 'My shop', 'example.com/newsletter'].map((text) =>
		texts.findIndex((entry) => entry.includes(text))
	);
	expect(order.every((index) => index >= 0)).toBe(true);
	expect([...order].sort((a, b) => a - b)).toEqual(order);
	await expect(tab.getByText('Prints and posters')).toBeVisible();
	await expect(tab.getByText('example.org/pasted')).toHaveCount(0);
	await tab.close();
});

test('a Sections page: add, write, move, size and remove sections; unknown ones stay', async ({
	page
}) => {
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	// An unknown section and an unknown node inside a links column, both kept as stored.
	const carousel = {
		id: 'carousel',
		kind: 'container',
		label: 'Slides',
		layout: { $type: 'com.example.layout#carousel', speed: 3 },
		children: [
			{ id: 'slide', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'A slide' } }
		]
	};
	const widget = {
		id: 'widget',
		kind: 'leaf',
		content: { $type: 'com.example.widget', amount: 40 },
		fallback: { title: 'A foreign widget', uri: 'https://example.com/widget' }
	};
	await stored(
		person,
		[
			profile,
			carousel,
			{
				id: 'contact',
				kind: 'container',
				preset: 'links',
				layout: { $type: 'page.atmo.layout#flow' },
				children: [
					widget,
					{
						id: 'mail',
						kind: 'leaf',
						content: {
							$type: 'page.atmo.content#link',
							uri: 'mailto:a@example.com',
							title: 'Mail'
						},
						presentation: { $type: 'page.atmo.presentation#button' }
					}
				]
			}
		],
		'sections'
	);
	await open(page, person);
	await stubPreviews(page);
	await expect(page.locator('[data-atmo-readonly=carousel]')).toContainText('A slide');
	await expect(page.locator('[data-atmo-readonly=widget]')).toContainText('A foreign widget');

	// A text section.
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Text', exact: true }).click();
	const text = page.locator('[data-section-editor=text]').last();
	await text.getByRole('textbox', { name: 'Text' }).click();
	await page.keyboard.type('## Hello there');
	await page.keyboard.press('Enter');
	await page.keyboard.type('We make **maps**.');
	// A list section: blog posts, compact, 3 of them.
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'List', exact: true }).click();
	const list = page.locator('[data-section-editor=list]');
	// Bluesky posts look the same in every view: no view to pick.
	await expect(list.getByRole('radiogroup', { name: 'Look' })).toHaveCount(0);
	await list.getByRole('radio', { name: 'Blog posts' }).check();
	await list.getByRole('radio', { name: 'Compact' }).check();
	await list.getByRole('combobox').selectOption('3');
	// A heading for it.
	await page.getByRole('textbox', { name: 'List heading' }).fill('Writing');

	// Move the text section to the top, make it narrow; remove the links section.
	const textFrame = page.getByRole('region', { name: 'Text' });
	await textFrame.hover();
	for (let i = 0; i < 2; i++) {
		await textFrame.getByRole('button', { name: 'Move Text up' }).click();
	}
	await textFrame.getByRole('radio', { name: 'Narrow' }).check();
	// The links section: one link edited, the unknown node moved below it.
	const links = page.locator('[data-section-editor=links]');
	await links.getByRole('button', { name: 'Move A foreign widget' }).focus();
	await page.keyboard.press('ArrowDown');

	await save(page);

	const { sections } = await home(person);
	expect(sections.map((node) => node.id)).toEqual([
		'profile',
		'text',
		'carousel',
		'contact',
		'list'
	]);
	const [, textNode, carouselNode, contact, listNode] = sections;
	expect(textNode).toEqual({
		id: 'text',
		kind: 'leaf',
		preset: 'text',
		content: {
			$type: 'page.atmo.content#text',
			text: '## Hello there\n\nWe make **maps**.',
			format: 'markdown'
		},
		style: { width: 'narrow' }
	});
	expect(carouselNode).toEqual(carousel);
	expect((contact.children as Node[]).map((node) => node.id)).toEqual(['mail', 'widget']);
	expect((contact.children as Node[])[1]).toEqual(widget);
	expect(listNode).toMatchObject({
		label: 'Writing',
		preset: 'list',
		inputs: [{ name: 'main', source: { collection: 'site.standard.document' } }],
		generatedChildren: {
			input: 'main',
			binding: { $type: 'page.atmo.binding#documents', view: 'compact' },
			maxItems: 3
		}
	});

	// Reload, then remove a section and save again.
	await page.reload();
	await expect(page.locator('[data-atmo-editor][data-ready]')).toBeVisible({ timeout: 120_000 });
	await expect(page.locator('[data-section-editor=text]')).toContainText('We make maps.');
	const contactFrame = page.getByRole('region', { name: 'Links' });
	await contactFrame.hover();
	await contactFrame.getByRole('button', { name: 'Remove Links' }).click();
	await save(page);
	expect((await home(person)).sections.map((node) => node.id)).toEqual([
		'profile',
		'text',
		'carousel',
		'list'
	]);

	const tab = await published(page, person);
	await expect(tab.getByRole('heading', { name: 'Hello there' })).toBeVisible();
	await expect(tab.getByText('Writing', { exact: true })).toBeVisible();
	await expect(tab.getByText('A slide')).toBeVisible();
	await expect(tab.getByText('Mail', { exact: true })).toHaveCount(0);
	await tab.close();
});

test('the first page: its kind is asked once, then it opens in that editor', async ({ page }) => {
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await start(page, person, 'Sections');
	await stubPreviews(page);
	// An empty Sections page offers its first sections in place.
	await page.getByRole('button', { name: 'Text', exact: true }).click();
	const text = page.locator('[data-section-editor=text]');
	await text.getByRole('textbox', { name: 'Text' }).click();
	await page.keyboard.type('Hello from a new site');
	// Cmd/Ctrl+S saves.
	await page.keyboard.press('ControlOrMeta+s');
	await expect(page.locator('[data-atmo-saved]')).toBeVisible({ timeout: 30_000 });

	const saved = await home(person);
	expect(saved.page.value).toMatchObject({ path: '/', preset: 'sections' });
	expect(saved.sections.map((node) => node.id)).toEqual(['profile', 'text']);
	expect(saved.sections[0].presentation).toMatchObject({ position: 'top' });

	// Asked once: the stored page opens in its editor.
	await page.reload();
	await expect(page.locator('[data-atmo-editor][data-ready]')).toBeVisible({ timeout: 120_000 });
	await expect(page.locator('[data-atmo-first-page]')).toHaveCount(0);
	await expect(page.locator('[data-section-editor=text]')).toContainText('Hello from a new site');
	await expect(page.getByRole('radiogroup', { name: 'Page kind' })).toHaveCount(0);

	const tab = await published(page, person);
	await expect(tab.getByText('Hello from a new site')).toBeVisible();
	await tab.close();
});

/** The theme the published page is drawn in: the wrapper's attributes and two of its colours. */
async function publishedLook(tab: Page) {
	const site = tab.locator('[data-atmo-site]');
	return site.evaluate((element) => {
		const style = getComputedStyle(element);
		return {
			preset: element.getAttribute('data-preset'),
			surface: element.getAttribute('data-surface'),
			dark: element.classList.contains('dark'),
			accent: style.getPropertyValue('--accent-500').trim(),
			font: style.getPropertyValue('--theme-font-body').trim()
		};
	});
}

test('a new site: kind, then a look, saved; the published page has that look', async ({ page }) => {
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await signIn(page, person);
	const choice = page.locator('[data-atmo-first-page][data-ready]');
	await expect(choice).toBeVisible({ timeout: 120_000 });
	await choice.getByRole('button', { name: /^Links/ }).click();

	const look = page.locator('[data-atmo-first-look][data-ready]');
	await expect(look).toBeVisible();
	// Classic is chosen already.
	await expect(look.getByRole('radio', { name: 'Classic' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await look.getByRole('radio', { name: 'Playful' }).click();
	await look.getByRole('button', { name: 'Violet' }).click();
	await look.getByRole('button', { name: 'Continue' }).click();

	// The editor draws the page in that look at once.
	const editor = page.locator('[data-atmo-editor][data-ready]');
	await expect(editor).toBeVisible({ timeout: 120_000 });
	await expect(editor).toHaveAttribute('data-preset', 'playful-1');
	await save(page);

	const saved = await home(person);
	expect(saved.site.value.theme).toMatchObject({
		preset: 'playful-1',
		scheme: 'auto',
		accent: { name: 'violet' },
		base: { name: 'stone' },
		bodyFont: { family: 'Nunito', generic: 'rounded' },
		cardRadius: 'full',
		surface: 'elevated'
	});
	expect(saved.page.value).toMatchObject({ preset: 'links' });
	expect(saved.page.value).not.toHaveProperty('theme');

	const tab = await published(page, person);
	expect(await publishedLook(tab)).toMatchObject({
		preset: 'playful-1',
		surface: 'elevated',
		// violet-500
		accent: 'oklch(60.6% 0.25 292.717)'
	});
	expect((await publishedLook(tab)).font).toContain('Nunito');
	await tab.close();
});

test('the look of a stored site: changed from the top bar, only the theme is written', async ({
	page
}) => {
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await stored(
		person,
		[
			profile,
			{ id: 'intro', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'Hi' } }
		],
		'sections'
	);
	const before = await home(person);
	await open(page, person);
	const editor = page.locator('[data-atmo-editor]');
	// A site without a theme is classic, as it was drawn.
	await expect(editor).toHaveAttribute('data-preset', 'classic-1');

	await page.getByRole('button', { name: 'Look', exact: true }).click();
	const panel = page.locator('[data-atmo-look]');
	await panel.getByRole('radio', { name: 'Mono' }).click();
	await expect(editor).toHaveAttribute('data-preset', 'mono-1');
	await panel.getByRole('button', { name: 'Teal' }).click();
	await panel.getByRole('button', { name: 'Zinc' }).click();
	await panel.getByRole('radio', { name: 'Dark' }).click();
	await expect(editor).toHaveClass(/\bdark\b/);
	await save(page);

	const after = await home(person);
	// The page record was not written again.
	expect(after.page.cid).toBe(before.page.cid);
	const { theme, updatedAt: _updatedAt, ...rest } = after.site.value;
	const { updatedAt: _before, ...restBefore } = before.site.value;
	expect(rest).toEqual(restBefore);
	expect(theme).toMatchObject({
		preset: 'mono-1',
		scheme: 'dark',
		accent: { name: 'teal' },
		base: { name: 'zinc' },
		cardRadius: 'none',
		surface: 'bordered'
	});

	const tab = await published(page, person);
	expect(await publishedLook(tab)).toMatchObject({
		preset: 'mono-1',
		surface: 'bordered',
		dark: true,
		// teal-500
		accent: 'oklch(70.4% 0.14 182.503)'
	});
	await tab.close();
});
