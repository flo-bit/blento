import { describe, expect, it } from 'vitest';
import { resolveTheme } from '@atmo-dev/kit/page-theme';
import { validateRecord } from '@atmo-dev/kit/page';
import { readLook, setColor, setPreset, setScheme } from './look.ts';
import { emptyDoc, type EditorDoc } from './tree.ts';
import { editorTheme, siteTheme } from '../theme.ts';

const did = 'did:plc:alice';
const withTheme = (theme: unknown): EditorDoc => {
	const doc = emptyDoc(did);
	doc.site.value.theme = theme;
	return doc;
};

describe('the look', () => {
	it('reads a new site as classic, pink and stone, auto', () => {
		expect(readLook(emptyDoc(did))).toEqual({
			preset: 'classic-1',
			accent: 'pink',
			base: 'stone',
			scheme: 'auto'
		});
	});

	it('reads a site without a theme as what it shows: classic, pink, stone', () => {
		const doc = emptyDoc(did);
		delete doc.site.value.theme;
		expect(readLook(doc)).toEqual({
			preset: 'classic-1',
			accent: 'pink',
			base: 'stone',
			scheme: 'auto'
		});
	});

	it('an unknown preset and a hex accent read as none chosen', () => {
		const doc = withTheme({ preset: 'soft-1', accent: { r: 33, g: 87, b: 164 } });
		expect(readLook(doc)).toMatchObject({ preset: undefined, accent: undefined, base: 'stone' });
	});

	it('a preset stores its values, keeps the colours, the scheme and unknown fields', () => {
		const doc = withTheme({
			preset: 'classic-1',
			scheme: 'dark',
			accent: { r: 33, g: 87, b: 164 },
			base: { r: 113, g: 113, b: 123, name: 'zinc' },
			future: { kept: true }
		});
		setPreset(doc, 'mono-1');
		expect(doc.site.value.theme).toEqual({
			preset: 'mono-1',
			scheme: 'dark',
			accent: { r: 33, g: 87, b: 164 },
			base: { r: 113, g: 113, b: 123, name: 'zinc' },
			bodyFont: { family: 'Geist Mono', generic: 'mono' },
			headingFont: { family: 'Geist Mono', generic: 'mono' },
			cardRadius: 'none',
			buttonRadius: 'none',
			surface: 'bordered',
			density: 'compact',
			future: { kept: true }
		});
		expect(validateRecord(doc.site.value)).toEqual([]);
	});

	it('back to classic gives exactly what a converted site stores', () => {
		const doc = emptyDoc(did);
		const classic = structuredClone(doc.site.value.theme);
		setPreset(doc, 'playful-1');
		setPreset(doc, 'classic-1');
		expect(doc.site.value.theme).toEqual({
			...(classic as object),
			bodyFont: { family: 'Geist', generic: 'sans' },
			headingFont: { family: 'Geist', generic: 'sans' }
		});
		// Same drawing as before: the family is classic-1's default.
		expect(siteTheme(doc.site.value.theme).css).toBe(siteTheme(classic).css);
	});

	it('colours: palette names only, with the seed', () => {
		const doc = emptyDoc(did);
		setColor(doc, 'accent', 'teal');
		setColor(doc, 'base', 'zinc');
		setColor(doc, 'accent', 'not-a-colour');
		expect(doc.site.value.theme).toMatchObject({
			accent: { r: 0, g: 187, b: 167, name: 'teal' },
			base: { r: 113, g: 113, b: 123, name: 'zinc' }
		});
		expect(readLook(doc)).toMatchObject({ accent: 'teal', base: 'zinc' });
	});

	it('scheme: one of auto, light, dark', () => {
		const doc = emptyDoc(did);
		setScheme(doc, 'dark');
		setScheme(doc, 'sepia' as never);
		expect(readLook(doc).scheme).toBe('dark');
	});

	it('a change touches only the site theme, not the pages', () => {
		const doc = emptyDoc(did);
		const pages = JSON.stringify(doc.pages);
		const { theme: _theme, ...rest } = doc.site.value;
		setPreset(doc, 'minimal-1');
		setColor(doc, 'accent', 'blue');
		setScheme(doc, 'light');
		const { theme: _after, ...restAfter } = doc.site.value;
		expect(restAfter).toEqual(rest);
		expect(JSON.stringify(doc.pages)).toBe(pages);
	});
});

describe('editorTheme', () => {
	const stored = { preset: 'playful-1', accent: { r: 0, g: 166, b: 244, name: 'sky' } };

	it('sets the variables on the editor page, not the root, and the accent on the root', () => {
		const { css, attributes } = editorTheme(stored);
		expect(css).toContain("[data-atmo-site='editor'] {");
		expect(css).not.toMatch(/^:root,/m);
		const root = css.slice(css.lastIndexOf(':root {'));
		expect(root).toContain('--accent-500: oklch(68.5% 0.169 237.323);');
		expect(root).not.toContain('--base-');
		expect(root).not.toContain('--theme-');
		expect(attributes).toEqual({
			'data-preset': 'playful-1',
			'data-surface': 'elevated',
			'data-density': 'normal'
		});
	});

	it('the page overrides the site field by field, as on the published page', () => {
		const page = { accent: { r: 255, g: 32, b: 86, name: 'rose' } };
		const theme = resolveTheme(stored, page);
		expect(editorTheme(stored, page).css).toContain(`--accent-500: ${theme.accent.ramp[500]};`);
	});

	it('the same variables as the published page', () => {
		const vars = (css: string) =>
			[...css.matchAll(/(--[a-z0-9-]+): ([^;]+);/g)].map(([, name, value]) => `${name}:${value}`);
		const editor = new Set(vars(editorTheme(stored).css));
		for (const entry of vars(siteTheme(stored).css)) expect(editor).toContain(entry);
	});

	it('a fixed scheme is a class on the page', () => {
		expect(editorTheme({ ...stored, scheme: 'dark' }).scheme).toBe('dark');
	});
});
