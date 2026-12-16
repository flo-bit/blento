import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { designs, suggested, type Choice } from '#lib/page-editor/design/catalog.ts';
import Preview from './Preview.svelte';
import { avatar, copy } from './preview-content.ts';
import { homeDesigns } from './wobbly.ts';
import { previewLayouts } from './preview-layouts.ts';
import { media } from './preview-media.ts';
import { choiceTheme } from './preview-theme.ts';
import { layouts as entries, readLayout, type LayoutId } from './SwitcherLayouts.ts';

const page = vi.hoisted(() => ({ url: new URL('https://atmo.page/'), data: {} }));
vi.mock('$app/state', () => ({ page }));

/** Canvas is a board rather than a page, so it is checked apart. */
const layouts = entries.map(({ id }) => id).filter((id) => id !== 'canvas');
/** Don't count the legal menu, links' addresses or the board's screen-reader heading. */
const visibleText = (body: string) =>
	body
		.split('<footer')[0]
		.replace(/<h1[^>]*class="sr-only"[^>]*>.*?<\/h1>/gs, '')
		.replace(/<!--.*?-->/gs, '')
		.replace(/<[^>]*>/g, '\n')
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
const draw = (layout: LayoutId, design = designs[0]) =>
	render(Preview, { props: { layout, choice: suggested(design) } }).body;

describe('homepage preview', () => {
	it.each(entries)('$id: shows the site name and introduction once on the page', ({ id }) => {
		const body = draw(id);
		const lines = visibleText(body);
		expect(lines.filter((line) => line === copy.name)).toHaveLength(1);
		expect(lines.join(' ').split(copy.what)).toHaveLength(2);
		expect(lines.indexOf(copy.name)).toBeLessThan(
			lines.findIndex((line) => line.includes(copy.what))
		);
		expect(lines.join(' ')).not.toMatch(
			/\b(pulp|issue|salt air|warm keyboard|lorem ipsum|placeholder)\b/i
		);
		// Other layouts can rely on the dock instead of repeating its action.
		if (['grid', 'links', 'canvas'].includes(id))
			expect(body).toContain('https://atmo.page/edit/try');
		expect(body).not.toContain('Card unavailable');
	});

	it.each([
		['http://127.0.0.1:5184', 'https://atmo.page'],
		['https://preview.test', 'https://preview.test']
	])('keeps native trial anchors at the exact recipe URL on %s', (origin, site) => {
		const previous = page.url;
		try {
			page.url = new URL('/home-preview', origin);
			for (const { id } of entries) {
				const body = draw(id);
				const anchors = body.match(/<a\b[^>]*\bhref="[^"]*\/edit\/try[^"]*"[^>]*>/g) ?? [];
				if (['grid', 'links', 'canvas'].includes(id)) expect(anchors.length).toBeGreaterThan(0);
				for (const anchor of anchors) expect(anchor).toContain(`href="${site}/edit/try"`);
			}
		} finally {
			page.url = previous;
		}
	});

	it('links: offers the editor once, as a row', () => {
		expect(draw('links').match(/\/edit\/try/g)).toHaveLength(1);
	});

	it('canvas: is the board alone, with a way into the editor', () => {
		const body = draw('canvas');
		expect(body.match(/<h1[^>]*>atmo\.page<\/h1>/g)).toHaveLength(1);
		expect(body).toContain('https://atmo.page/edit/try');
		expect(body).not.toContain('class="page');
		expect(body).not.toContain('Card unavailable');
	});

	it.each(entries)('$id: has the legal links once, in the site menu outside the page', ({ id }) => {
		const body = draw(id);
		const menu = body.slice(body.indexOf('<footer'), body.indexOf('</footer>'));
		expect(body.split('<footer')).toHaveLength(2);
		expect(menu).toContain('atmo.page · Legal');
		for (const path of ['privacy', 'terms', 'imprint']) expect(menu).toContain(`href="/${path}"`);
		expect(body.replace(menu, '')).not.toMatch(/\/(privacy|terms|imprint)\b|colophon/i);
	});

	it('offers thirteen pages, and still opens old Hero and Collage links', () => {
		expect(entries).toHaveLength(13);
		expect(entries.slice(-2).map(({ id }) => id)).toEqual(['blog', 'feed']);
		expect(entries.some(({ id }) => (id as string) === 'hero')).toBe(false);
		expect(readLayout('hero')).toBe('strip');
		expect(readLayout('collage')).toBe('grid');
		expect(readLayout('canvas')).toBe('canvas');
		for (const other of [null, 'nope', 'constructor']) expect(readLayout(other)).toBe('grid');
	});

	it.each(layouts)('%s: shows each photo at most once, and no old artwork', (layout) => {
		const body = draw(layout);
		for (const { src } of Object.values(media))
			expect(body.split(`src="https://atmo.page${src}"`).length - 1).toBeLessThanOrEqual(1);
		expect(body).not.toMatch(/Lisbon|lisbon|corgi/);
	});

	it('grid: starts with the profile picture, then the name', () => {
		const body = draw('grid');
		const picture = body.indexOf(`src="https://atmo.page${avatar}"`);
		expect(picture).toBeGreaterThan(0);
		expect(picture).toBeLessThan(body.indexOf('profile-name'));
	});

	it.each(layouts.filter((id) => id !== 'grid'))('%s: has no profile picture', (layout) => {
		const body = draw(layout);
		const start = body.indexOf('profile-avatar');
		// Only the hidden placeholder: nothing loads a picture before the name.
		if (start >= 0)
			expect(body.slice(start, body.indexOf('profile-name', start))).not.toContain('<img');
	});

	it.each(homeDesigns)('draws the longer pages in $name', (design) => {
		for (const layout of previewLayouts)
			expect(draw(layout, design)).toContain(`data-layout-preview="${layout}"`);
	});

	it.each(designs)('keeps $name inside the preview', (design) => {
		const { css, scheme, attributes } = choiceTheme(suggested(design));
		expect(css).not.toContain(':root');
		expect(css).toContain(`--theme-heading-weight: ${design.weight}`);
		// Light or dark is the device's: preview-choice.test.ts.
		expect(scheme).toBeUndefined();
		expect(attributes).toHaveProperty('data-design-colors');
	});

	it('uses chosen colors over the palette', () => {
		const choice: Choice = {
			...suggested(designs[0]),
			locked: true,
			overrides: { accent: { r: 12, g: 34, b: 56 } }
		};
		expect(choiceTheme(choice).css).toContain('--design-accent: rgb(12 34 56)');
	});
});
