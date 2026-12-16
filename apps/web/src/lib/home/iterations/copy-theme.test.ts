import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { editorTheme, EDITOR_SCOPE } from '#lib/atmo/theme.ts';
import { applyChoice, designs, suggested, type Choice } from '#lib/page-editor/design/catalog.ts';
import { copyChoice, copyTheme, pointAtEditor } from './copy-theme.ts';
import { paletteRoles } from './preview-palette.ts';
import { storedTheme } from './preview-theme.ts';
import { homeDesigns, wobbly } from './wobbly.ts';

const dressed = (theme: unknown, page?: unknown) =>
	copyTheme(editorTheme(theme, page), 'links', theme, page);
const paperback = homeDesigns.find(({ name }) => name === 'Paperback')!;

describe('the look of a local copy', () => {
	it('points every rule of the preview at the editor', () => {
		// Read here: the test environment empties imported stylesheets.
		const copyRules = ['preview-palette', 'wobbly']
			.map((name) => readFileSync(new URL(`./${name}.css`, import.meta.url), 'utf8'))
			.map(pointAtEditor)
			.join('\n');
		expect(copyRules).toContain(EDITOR_SCOPE);
		// What the preview has and the editor does not.
		expect(copyRules).not.toMatch(
			/home-preview['"]|\.identity|a\.row-card|is\(\.grid-card, \.place\)/
		);
		expect(copyRules.match(/\[data-row\]:nth-child\(4n/g)).toHaveLength(3);
		expect(copyRules).toContain('& > span, & > .flex-1 {');
		expect(copyRules).toContain(
			":is([data-flip-id='preview-name-atmo'], [data-node='preview-name-atmo']) p"
		);
	});

	it('targets both section and card wrappers when a layout is edited', () => {
		const selectors = pointAtEditor(
			"[data-atmo-site='home-preview'][data-layout-preview='mosaic'] #preview-opening [data-flip-id='preview-what'] .copy p"
		);
		expect(selectors).toBe(
			`${EDITOR_SCOPE}[data-layout-preview='mosaic'] :is(#preview-opening, [data-section='preview-opening']) :is([data-flip-id='preview-what'], [data-node='preview-what']) .copy p`
		);
	});

	it.each(homeDesigns)('$name: keeps its name and all its colors', (design) => {
		for (const scheme of ['light', 'dark'] as const) {
			const choice: Choice = {
				...suggested(design),
				palette: 'Ultraviolet',
				scheme,
				locked: true,
				overrides: { accent: { r: 12, g: 130, b: 56 }, base: { r: 90, g: 40, b: 20 } }
			};
			const theme = storedTheme(choice, scheme);
			const read = copyChoice(theme, scheme === 'dark');
			expect(read.design).toBe(design);
			const view = dressed(theme);
			expect(view.attributes).toMatchObject({
				'data-home-theme': design.name,
				'data-layout-preview': 'links'
			});
			for (const mode of ['light', 'dark'] as const)
				for (const [name, value] of Object.entries(paletteRoles(choice, mode)))
					expect(view.css).toContain(`${name}: ${value};`);
		}
	});

	it('gives Wobbly its dots, and takes them away with the theme', () => {
		const theme = storedTheme(suggested(wobbly));
		expect(dressed(theme).css).toContain('--dot-3: #8fe3c4');
		const now = copyChoice(theme, false);
		const next = applyChoice(theme, now, { ...now, design: designs[0] });
		const view = dressed(next);
		expect(view.attributes['data-home-theme']).toBe(designs[0].name);
		expect(view.css).not.toContain('--dot-3: #8fe3c4');
	});

	it('follows a palette changed in the editor', () => {
		const theme = storedTheme({ ...suggested(paperback), palette: 'Ultraviolet', locked: true });
		const now = copyChoice(theme, false);
		const view = dressed(applyChoice(theme, now, { ...now, palette: 'Cobalt' }));
		const roles = paletteRoles({ ...suggested(paperback), palette: 'Cobalt' }, 'light');
		expect(view.css).toContain(`--home-accent-ink: ${roles['--home-accent-ink']};`);
	});

	it('keeps a page that is always light in its own colors on a dark device', () => {
		const theme = { ...storedTheme(suggested(paperback)), scheme: 'light' };
		const { css } = dressed(theme);
		const { '--home-accent-ink': light } = paletteRoles(suggested(paperback), 'light');
		const { '--home-accent-ink': dark } = paletteRoles(suggested(paperback), 'dark');
		expect(light).not.toBe(dark);
		expect(css).toContain(`--home-accent-ink: ${light};`);
		expect(css).not.toContain(`--home-accent-ink: ${dark};`);
	});

	it('changes nothing in the stored theme', () => {
		const theme = storedTheme(suggested(wobbly));
		const before = JSON.stringify(theme);
		dressed(theme);
		expect(JSON.stringify(theme)).toBe(before);
	});
});
