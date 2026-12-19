import { readFileSync, readdirSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { designs, family } from '#lib/page-editor/design/catalog.ts';
import Preview from './Preview.svelte';
import { avatar, siteOf } from './preview-content.ts';
import { layoutDefault } from './preview-choice.ts';
import { homeTheme } from './home-state.ts';
import { editSections } from './edit-draft.ts';
import { sectionLook } from '#lib/page/section-look.ts';
import { media } from './preview-media.ts';
import { homeDesigns } from './wobbly.ts';
import { layouts as entries, readLayout, type LayoutId } from './SwitcherLayouts.ts';

const page = vi.hoisted(() => ({ url: new URL('https://atmo.page/'), data: {} }));
vi.mock('$app/state', () => ({ page }));

const href = (path: string) => (path === '/' ? '/?layout=x' : `/?layout=x&page=${path}`);
/** Don't count links' addresses or the board's screen-reader heading. */
const visibleText = (body: string) =>
	body
		// The published footer: "made with atmo.page", Imprint and Privacy.
		.replace(/made with <a[^>]*>\s*atmo\.page\s*<\/a>/g, '')
		.replace(/<h1[^>]*class="sr-only"[^>]*>.*?<\/h1>/gs, '')
		.replace(/<!--.*?-->/gs, '')
		.replace(/<[^>]*>/g, '\n')
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
const meta = {
	title: 'atmo.page',
	description: 'Free websites',
	canonical: 'https://atmo.page/',
	openGraphImage: 'https://atmo.page/atmo/og-home.png'
};
const draw = (layout: LayoutId, choice = layoutDefault(layout), path = '/') =>
	render(Preview, { props: { layout, choice, path, href, meta } });

describe('the homepage draws the starter as it would be published', () => {
	it.each(entries.filter(({ id }) => id !== 'blank'))(
		'$id: names the site and says what it is, once',
		({ id }) => {
			const lines = visibleText(draw(id).body);
			const site = siteOf(id);
			expect(lines.filter((line) => line === site.name)).toHaveLength(1);
			expect(lines.join(' ').split(site.description)).toHaveLength(2);
			expect(lines.join(' ')).not.toMatch(/\b(pulp|issue|salt air|warm keyboard|lorem ipsum)\b/i);
		}
	);

	it.each(entries)('$id: through the published renderer, with no homepage styles', ({ id }) => {
		const { body, head } = draw(id);
		expect(body).toContain('data-atmo-site="stored"');
		expect(body).not.toMatch(/data-layout-preview|data-home-theme|home-preview/);
		expect(head).not.toContain('data-home-preview');
		expect(body).not.toContain('Card unavailable');
	});

	it('has no stylesheet of its own for a layout or a style', () => {
		const here = new URL('.', import.meta.url);
		expect(readdirSync(here).filter((file) => file.endsWith('.css'))).toEqual([]);
		for (const file of ['Preview.svelte', '../Home.svelte']) {
			const source = readFileSync(new URL(file, here), 'utf8');
			expect(source).not.toMatch(/import '[^']*\.css'|data-layout-preview|data-home-theme/);
		}
	});

	it.each(entries)('$id: draws its photos from this site, each once', ({ id }) => {
		const body = draw(id).body;
		expect(body).not.toContain('blob:');
		for (const { src } of Object.values(media))
			expect(body.split(`src="https://atmo.page${src}"`).length - 1).toBeLessThanOrEqual(1);
		expect(body).not.toContain('blob:');
	});

	it('grid: starts with the profile picture, then the name', () => {
		const body = draw('grid').body;
		const picture = body.indexOf(`src="https://atmo.page${avatar}"`);
		expect(picture).toBeGreaterThan(0);
		expect(picture).toBeLessThan(body.indexOf('profile-name'));
	});

	it.each(['links', 'gallery'] as const)('%s: keeps the name without a picture', (layout) => {
		const body = draw(layout).body;
		expect(body).toContain('profile-name');
		expect(body).not.toContain('profile-avatar');
	});

	const css = (query: string) => homeTheme(new URLSearchParams(query)).css;
	const fonts = (text: string) => [...text.matchAll(/--theme-font-[\w-]+:[^;]+/g)].join();
	it.each(homeDesigns)('$name: sets the page in its own type', (design) => {
		const theme = css(`layout=links&theme=${design.name}`);
		expect(fonts(theme)).toContain(family(design.heading).split(',')[0]);
		expect(theme).toContain(`--theme-heading-weight: ${design.weight}`);
	});

	it('colors alone never change the type', () => {
		for (const { id } of entries) {
			const before = css(`layout=${id}`);
			const after = css(`layout=${id}&colors=Cobalt`);
			expect(fonts(after)).toEqual(fonts(before));
			if (layoutDefault(id).palette !== 'Cobalt') expect(after).not.toEqual(before);
		}
	});

	it('Projects: links each print to its own page, and opens a page from the address', () => {
		const index = draw('carousel').body;
		expect(index).toContain(`href="${href('/toucan').replace('&', '&amp;')}"`);
		expect(index.match(/class="project-cover"/g)).toHaveLength(3);
		const study = draw('carousel', layoutDefault('carousel'), '/toucan').body;
		expect(study).toContain('aria-current="page"');
		expect(visibleText(study).join(' ')).toContain('Toucan');
	});

	it('opens the home page for a page the layout does not have', () => {
		const body = draw('grid', layoutDefault('grid'), '/toucan').body;
		expect(body).toContain('profile-name');
		expect(body).not.toContain('Toucan');
	});

	it('has the homepage’s title and sharing image, once, and no guest identity', () => {
		const { head } = draw('carousel', layoutDefault('carousel'), '/toucan');
		expect(head.match(/<title>/g)).toHaveLength(1);
		expect(head).toContain('<title>atmo.page</title>');
		expect(head.match(/property="og:image"/g)).toHaveLength(1);
		expect(head).toContain('https://atmo.page/atmo/og-home.png');
		expect(head).not.toContain('did:example');
	});

	it.each(['music', 'magazine', 'essay'] as const)(
		'%s: keeps its rows and text inside the page’s margins',
		(layout) => {
			const sections = editSections(layout, 'https://atmo.page')!;
			for (const section of sections) {
				const look = sectionLook(section as never);
				// Photos may run to the edge; words and rows keep a margin.
				const json = JSON.stringify(section);
				const text = json.includes('page.atmo.content#text') && !json.includes('$link');
				if (look.width === 'full' && text)
					expect(look.surface ?? look.color, `${section.id} runs to the edge`).toBeDefined();
			}
		}
	);

	it('Blog: opens a sample post on the starter’s own post page', () => {
		const list = draw('blog').body;
		const link = /href="(\/\?layout=x&amp;page=\/posts\/[\w-]+)"/.exec(list)?.[1];
		expect(link).toBeTruthy();
		const path = new URLSearchParams(link!.replaceAll('&amp;', '&').split('?')[1]).get('page')!;
		const post = draw('blog', layoutDefault('blog'), path).body;
		expect(post).toContain('<article');
		expect(post).not.toContain('Not found.');
	});

	it('offers Blank and eleven layouts, and still opens old Hero, Collage, Webspace and Canvas links', () => {
		expect(entries).toHaveLength(12);
		expect(readLayout('blank')).toBe('blank');
		for (const gone of ['webspace', 'canvas'])
			expect(entries.some(({ id }) => (id as string) === gone)).toBe(false);
		expect(readLayout('canvas')).toBe('grid');
		expect(readLayout('hero')).toBe('strip');
		expect(readLayout('collage')).toBe('grid');
		expect(readLayout('webspace')).toBe('grid');
		for (const other of [null, 'nope', 'constructor']) expect(readLayout(other)).toBe('grid');
	});

	it('starts each layout in a style and palette of its own', () => {
		const starts = entries.map(({ id }) => layoutDefault(id));
		expect(new Set(starts.map((c) => `${c.design.name}/${c.palette}`)).size).toBe(entries.length);
		const used = new Set(starts.map((c) => c.design.name));
		// Candy started Canvas, which is not offered for now; it stays in the style picker.
		for (const design of homeDesigns)
			if (design.name !== 'Candy') expect(used).toContain(design.name);
		expect(designs).toContain(starts[0].design);
	});
});
