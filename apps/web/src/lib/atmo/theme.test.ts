import { describe, expect, it } from 'vitest';
import { palette, toColor } from '@atmo-dev/kit/page';
import { designs, applyChoice, readChoice } from '#lib/page-editor/design/catalog.ts';
import { nodeColor, sha256, siteTheme, editorTheme, previewTheme } from './theme.ts';

const classic = {
	preset: 'classic-1',
	scheme: 'auto',
	accent: toColor('sky'),
	base: toColor('zinc'),
	bodyFont: { generic: 'sans' },
	headingFont: { generic: 'sans' },
	cardRadius: 'xl',
	buttonRadius: 'xl',
	surface: 'flat',
	density: 'normal'
};

describe('siteTheme', () => {
	it("gives today's look for classic-1: exact ramps, the card radius and margins", () => {
		const theme = siteTheme(classic);
		expect(theme.scheme).toBeUndefined();
		expect(theme.attributes).toEqual({
			'data-preset': 'classic-1',
			'data-surface': 'flat',
			'data-density': 'normal'
		});
		expect(theme.css).toContain('--accent-500: oklch(68.5% 0.169 237.323);');
		expect(theme.css).toContain('--base-500: oklch(55.2% 0.016 285.938);');
		expect(theme.css).toContain('--theme-card-radius: 1.5rem;');
		expect(theme.css).toContain('--theme-card-margin: 12px;');
		expect(theme.css).toContain('--theme-card-margin-wide: 16px;');
		// Dark follows the class set on <html> (SystemMode.svelte), not the browser preference.
		expect(theme.css).toContain(":root:where(.dark, [data-theme='dark'])");
		expect(theme.css).not.toContain('@media');
	});

	it.each(designs)('exposes $name on the page and canvas, independent of the preset', (design) => {
		const current = readChoice({}, false);
		const theme = applyChoice({}, current, { ...current, design });
		for (const view of [siteTheme, editorTheme]) {
			expect(view(theme).attributes['data-card-theme']).toBe(design.name);
			expect(view(theme, { designName: 'Swiss' }).attributes['data-card-theme']).toBe('Swiss');
			for (const designName of ['Current', 'candy', '<script>', ['Swiss']]) {
				expect(view(theme, { designName }).attributes).not.toHaveProperty('data-card-theme');
			}
			if (design.name === 'Wobbly') {
				expect(view(theme).attributes).toHaveProperty('data-shaped-cards');
				expect(view(theme, { cardRadius: 'none' }).attributes).not.toHaveProperty(
					'data-shaped-cards'
				);
			}
		}
	});

	it('keeps the selected card surface when a design still carries its original finish', () => {
		const theme = {
			designName: 'Wobbly',
			surface: 'elevated',
			designFinish: { weight: 900, shadow: 'lift', border: 0 }
		};
		for (const view of [siteTheme, editorTheme]) {
			expect(view(theme, { surface: 'flat' }).attributes).not.toHaveProperty('data-shadow');
			const bordered = view(theme, { surface: 'bordered' });
			expect(bordered.attributes).not.toHaveProperty('data-shadow');
			expect(bordered.css).toContain('--theme-card-border-width: 1px;');
			expect(view(theme).attributes['data-shadow']).toBe('lift');
		}
	});

	it('knows every palette name the migration writes', () => {
		for (const name of Object.keys(palette)) {
			const css = siteTheme({ accent: toColor(name), base: toColor(name) }).css;
			expect(css, name).not.toContain('NaN');
		}
	});

	it('lets a page replace single fields', () => {
		const theme = siteTheme(classic, { accent: toColor('rose'), scheme: 'dark' });
		expect(theme.scheme).toBe('dark');
		expect(theme.css).toContain('--accent-500: oklch(64.5% 0.246 16.439);');
		expect(theme.css).toContain('--base-500: oklch(55.2% 0.016 285.938);');
	});

	it('previews another preset with the site colours', () => {
		const theme = siteTheme(classic, undefined, 'mono-1');
		expect(theme.attributes['data-preset']).toBe('mono-1');
		expect(theme.css).toContain('--theme-card-radius: 0px;');
		expect(theme.css).toContain('--accent-500: oklch(68.5% 0.169 237.323);');
		expect(siteTheme(classic, undefined, 'nope').attributes['data-preset']).toBe('classic-1');
	});

	it('shares only validated optional typography with the editor, letting the page override individual choices', () => {
		const theme = {
			...classic,
			headingTracking: 'open',
			bodyLeading: 'compact',
			buttonStyle: 'print'
		};
		const page = { headingTracking: 'tight', textMeasure: 'medium', bodyLeading: '1em; color:red' };
		for (const view of [siteTheme, editorTheme]) {
			expect(view(theme, page).attributes).toEqual({
				...view(classic).attributes,
				'data-heading-tracking': 'tight',
				'data-body-leading': 'compact',
				'data-text-measure': 'medium',
				'data-button-style': 'print'
			});
			expect(
				view({
					...classic,
					headingTracking: ['open'],
					bodyLeading: 1.2,
					textMeasure: '200ch',
					buttonStyle: '__proto__'
				})
			).toEqual(view(classic));
		}
	});

	it('never emits a stored string', () => {
		const theme = siteTheme({
			preset: '</style><script>',
			scheme: 'sepia',
			accent: { r: 'x' },
			cardRadius: 'url(evil)',
			bodyFont: { family: '</style>', generic: '</style>' },
			surface: 'glass'
		});
		expect(theme.css).not.toMatch(/<|url\(|glass|sepia/);
		expect(JSON.stringify(theme.attributes)).not.toContain('<');
	});
});

describe('sha256', () => {
	it('is the CSP source of a style body', async () => {
		expect(await sha256('')).toBe('sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=');
	});
});

describe('card accents', () => {
	it('uses a full-strength dark accent on the page, canvas and theme samples', () => {
		for (const preset of ['classic-1', 'minimal-1', 'mono-1', 'playful-1']) {
			const theme = { preset, scheme: 'dark' };
			for (const view of [
				siteTheme(theme),
				editorTheme(theme),
				previewTheme(theme, preset, '.sample')
			]) {
				expect(view.css).toContain('--theme-card-accent-bg: var(--accent-500)');
				expect(view.css).toMatch(/--theme-card-accent-text: var\(--base-9[05]0\)/);
			}
		}
	});
});

describe('nodeColor', () => {
	it('uses the palette class for accents, else inline ramp variables', () => {
		expect(nodeColor(toColor('teal'))).toEqual({ name: 'teal' });
		expect(nodeColor({ r: 1, g: 2, b: 3 }).style).toMatch(/^--accent-50:oklch\(/);
		expect(nodeColor(toColor('stone')).style).toContain('--accent-500:oklch(55.3% 0.013 58.071);');
		expect(nodeColor({ r: 1, g: 2, b: 'x' })).toEqual({});
		expect(nodeColor(undefined)).toEqual({});
		expect(nodeColor(null)).toEqual({});
	});
});
