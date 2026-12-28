import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import Samples from '#lib/page-editor/design/Samples.svelte';
import { contrast } from '@atmo-dev/kit/page-theme';
import {
	designs,
	family,
	palettes,
	rgb,
	swatch,
	type Swatch
} from '#lib/page-editor/design/catalog.ts';
import {
	effective,
	layoutDefault,
	paletteNames,
	colorsOf,
	pickColor,
	pickPalette,
	pickTheme,
	readStyle,
	writeStyle
} from './preview-choice.ts';
import Switcher from './Switcher.svelte';
import Colors from './SwitcherColors.svelte';
import Fan from './SwitcherFan.svelte';
import { printInks } from './SwitcherFace.svelte';
import { homeDesigns } from './wobbly.ts';
import { layouts as allLayouts } from './SwitcherLayouts.ts';

const layouts = allLayouts.filter(({ id }) => id !== 'blank');

// A wheel stops its animation when it goes away, on the server too.
vi.stubGlobal('cancelAnimationFrame', () => {});

const choice = readStyle(new URLSearchParams());
const nothing = () => {};
const colors = (picked = choice) =>
	render(Colors, {
		props: { choice: picked, mix: undefined, onchoice: nothing, ontry: nothing }
	}).body;

describe('homepage colors', () => {
	it('shows palettes as colors, a number, a mark and a name, without labels', () => {
		const body = colors();
		const text = body
			.replace(/<[^>]*>/g, ' ')
			.trim()
			.split(/\s+/);
		expect(text).toEqual(paletteNames.flatMap((name, i) => [String(i + 1).padStart(2, '0'), name]));
		expect(body).not.toContain('title=');
		for (const name of paletteNames) {
			expect(body).toContain(`aria-label="Select ${name}"`);
			for (const part of ['Accent', 'Secondary', 'Base'])
				expect(body).toMatch(new RegExp(`aria-label="Edit ${part} #[\\da-f]{6} in ${name}"`));
		}
		const at = ['accent', 'secondary', 'base'].map((role) => body.indexOf(`data-role="${role}"`));
		expect(at).toEqual([...at].sort((a, b) => a - b));
	});
	it.each(designs)('sets palette names like the headings of $name', (design) => {
		const body = colors(pickPalette({ ...choice, design }, 'Cobalt'));
		expect(body).toContain(`--palette-weight: ${design.weight}`);
		expect(body).toContain(`--palette-font: ${family(design.heading).replaceAll('"', '&quot;')}`);
	});
	it('applies palettes without a button, and has no way back to press', () => {
		const body = colors();
		expect(body).not.toContain('Apply color');
		expect(body).not.toMatch(/\b(Back|Choose|Chosen|Select)\b(?! \w)/);
	});
	it('shows nothing but the cards when the colors are not the theme’s', () => {
		const picked = colors(pickPalette(choice, 'Ultraviolet'));
		expect(picked).not.toContain('Use theme colors');
		expect(picked.match(/<button/g)).toHaveLength(paletteNames.length * 4);
	});
	it('applies a single color with one check', () => {
		const items = ['Default', 'red'].map((name, serial) => ({
			name,
			serial,
			role: 'accent' as const,
			colors: ['ff0000', 'ff0000', '000000', 'ff0000'] as Swatch
		}));
		const props = { items, initial: 1, raised: 1, onactivate: nothing, onapply: nothing };
		const { body } = render(Samples, { props });
		expect(body.split('aria-label="Apply color"').length - 1).toBe(1);
	});
	it('changes one color and can take it back', () => {
		const accent = { r: 1, g: 2, b: 3 };
		const mixed = pickColor(choice, 'accent', accent);
		expect(mixed).toMatchObject({ locked: true, overrides: { accent } });
		expect(pickColor(mixed, 'accent')).toMatchObject({ locked: true, overrides: undefined });
		const params = new URLSearchParams();
		writeStyle(params, mixed);
		expect(params.get('colors')).toBe('Signal');
	});
});

describe('the editor’s paint samples', () => {
	it('have no check and keep their own fan', () => {
		const items = paletteNames.map((name) => ({
			name,
			colors: swatch({ ...choice, palette: name })
		}));
		const { body } = render(Samples, { props: { items, initial: 0, onselect: nothing } });
		expect(body).toContain('data-picker="fan"');
		for (const text of ['Signal', 'class="edition', 'Accent<']) expect(body).toContain(text);
		expect(body).not.toContain('Apply color');
		expect(body).not.toMatch(/class="swatch[^"]*\bwheel\b/);
		expect(body.indexOf('data-role="base"')).toBeLessThan(body.indexOf('data-role="secondary"'));
		expect(Object.keys(palettes)).toHaveLength(items.length);
	});
});

describe('the dock', () => {
	const wheel = (fan: 'layout' | 'theme', picked = choice) =>
		render(Fan, {
			props: {
				fan,
				layout: 'links',
				choice: picked,
				mix: undefined,
				onlayout: nothing,
				onchoice: nothing,
				ontry: nothing
			}
		}).body;
	it.each(['layout', 'theme'] as const)(
		'prints one numbered, single-action card per %s in the selected palette',
		(fan) => {
			const design = designs.find(({ name }) => name === 'Candy')!;
			const picked = pickColor({ ...choice, design }, 'accent', { r: 1, g: 2, b: 3 });
			const body = wheel(fan, picked);
			const items = fan === 'layout' ? layouts : homeDesigns;
			const cards = body.match(/<button\b[^>]*class="design-sample.*?<\/button>/gs)!;
			expect(cards).toHaveLength(items.length);
			expect(body.match(/data-raised=/g)).toHaveLength(1);
			expect(body).toContain(`--palette-font: ${family(design.heading).replaceAll('"', '&quot;')}`);
			cards.forEach((card, i) => {
				const { name } = items[i];
				expect(card).toContain(`aria-label="${name}"`);
				// A theme's card is in its own colors; a template's in what is on the page.
				const own = fan === 'theme' ? swatch(pickTheme(picked, homeDesigns[i])) : swatch(picked);
				expect(card).toContain(`--paper: #${own[0]}`);
				expect(card).toContain(`--pop: #${own[3]}`);
				expect(card.match(/clip-path: polygon/g)).toHaveLength(2);
				const text = card.replace(/<[^>]*>|\s/g, '');
				expect(text).toBe(
					String(i + 1).padStart(2, '0') + (fan === 'theme' ? 'Aa.' : '') + name.replaceAll(' ', '')
				);
				if (fan === 'theme') {
					const candidate = homeDesigns[i];
					expect(card).toContain(
						`--heading: ${family(candidate.heading).replaceAll('"', '&quot;')}`
					);
					expect(card).toContain(`--weight: ${candidate.weight}`);
					expect(card).toContain(`--case: ${candidate.casing ?? 'none'}`);
					const tracking = { tight: '-0.045em', regular: '0em', open: '0.045em' };
					expect(card).toContain(`--tracking: ${tracking[candidate.headingTracking ?? 'regular']}`);
					if (candidate.outline) expect(card).toContain(`data-outline="${candidate.outline}"`);
				}
			});
		}
	);
	it('gives every layout its own two-ink illustration, without text or external media', () => {
		const marks = wheel('layout').match(/<svg\b.*?<\/svg>/gs)!;
		expect(new Set(marks).size).toBe(layouts.length);
		for (const mark of marks) {
			expect(mark).toContain('currentColor');
			expect(mark).toContain('var(--detail)');
			expect(mark).not.toMatch(/<(image|text)\b|#[\da-f]{6}/);
		}
	});
	it.each(['light', 'dark'] as const)(
		'keeps marks legible on %s monochrome palettes and custom mixes',
		(scheme) => {
			const mono = swatch({ ...choice, scheme, palette: 'Phosphor' });
			expect(printInks(mono).detail).not.toBe('var(--pop)');
			const flat = printInks(['eeeeee', 'ffffff', '111111', 'eeeeee', 'eeeeee']);
			expect(flat.primary).not.toBe('eeeeee');
			expect(flat.detail).not.toBe('var(--pop)');
		}
	);
	it.each(['light', 'dark'] as const)(
		'keeps %s body text and small sample labels legible',
		(scheme) => {
			for (const palette of paletteNames) {
				const colors = swatch({ ...choice, scheme, palette });
				const [paper, panel, text, accent, field = accent] = colors;
				const { index, name, primary } = printInks(colors);
				for (const bg of [paper, panel])
					expect(contrast(rgb(text), rgb(bg)), palette).toBeGreaterThanOrEqual(7);
				for (const [fg, bg] of [
					[index, accent],
					[name, paper],
					[primary, field]
				])
					expect(contrast(rgb(fg), rgb(bg)), palette).toBeGreaterThanOrEqual(4.5);
			}
		}
	);
	it('starts closed, with Start editing beside Templates and Themes', () => {
		const { body } = render(Switcher, {
			props: { layout: 'links', choice, onlayout: nothing, onchoice: nothing, ontry: nothing }
		});
		expect(body).not.toContain('role="dialog"');
		expect(body).toContain('aria-label="Start editing: Links"');
		expect(body).toContain('aria-label="Templates: Links"');
		expect(body).toContain('aria-label="Themes: Swiss"');
		expect(body).not.toContain('data-fan="colors"');
		expect(body).not.toMatch(/Make it yours|Set style|Set colors|>\s*Layout\s*</);
		expect(designs).toContain(choice.design);
	});
	it('names an alternative palette with its theme', () => {
		const { body } = render(Switcher, {
			props: {
				layout: 'grid',
				choice: pickPalette(choice, 'Cobalt'),
				onlayout: nothing,
				onchoice: nothing,
				ontry: nothing
			}
		});
		expect(body).toContain('aria-label="Themes: Swiss, Cobalt"');
	});
	it('offers the raised theme’s curated colors as small swatches', () => {
		const body = wheel('theme', effective('grid', {}));
		const group = /aria-label="Colors for Swiss"(.*?)<\/div>/s.exec(body)![1];
		const names = [...group.matchAll(/data-swatch="([^"]+)"/g)].map(([, name]) => name);
		expect(names).toEqual(colorsOf(homeDesigns[0]));
		expect(group.match(/aria-pressed="true"/g)).toHaveLength(1);
		// A palette from elsewhere (an old link) is offered too, as the current one.
		const other = wheel('theme', pickPalette(choice, 'Bonbon'));
		expect(other).toContain('data-swatch="Bonbon"');
		expect(wheel('layout')).not.toContain('data-swatch');
	});
	it('calls Bento by its name for new visitors', () => {
		expect(layouts[0]).toMatchObject({ id: 'grid', name: 'Bento' });
		expect(layouts.map(({ name }) => name)).not.toContain('Blento');
	});
	it('prints each layout card in the style and colors selecting it shows', () => {
		const resolve = (id: (typeof layouts)[number]['id']) => effective(id, {});
		const body = render(Fan, {
			props: {
				fan: 'layout',
				layout: 'grid',
				choice: effective('grid', {}),
				mix: undefined,
				onlayout: nothing,
				onchoice: nothing,
				ontry: nothing,
				resolve
			}
		}).body;
		const cards = body.match(/<button\b.*?<\/button>/gs)!;
		layouts.forEach(({ id }, i) => {
			// In the page's light or dark, which the dock follows.
			const own = { ...layoutDefault(id), scheme: 'light' as const };
			expect(cards[i]).toContain(`--paper: #${swatch(own)[0]}`);
			expect(cards[i]).toContain(
				`--heading: ${family(own.design.heading).replaceAll('"', '&quot;')}`
			);
		});
		// A picked style reaches every card; the colors stay each layout's own.
		const candy = designs.find(({ name }) => name === 'Candy')!;
		const picked = render(Fan, {
			props: {
				fan: 'layout',
				layout: 'grid',
				choice: effective('grid', { design: candy }),
				mix: undefined,
				onlayout: nothing,
				onchoice: nothing,
				ontry: nothing,
				resolve: (id) => effective(id, { design: candy })
			}
		}).body.match(/<button\b.*?<\/button>/gs)!;
		layouts.forEach(({ id }, i) => {
			expect(picked[i]).toContain(`--heading: ${family('nunito').replaceAll('"', '&quot;')}`);
			expect(picked[i]).toContain(
				`--paper: #${swatch({ ...layoutDefault(id), scheme: candy.scheme })[0]}`
			);
		});
	});
	it('opens the layouts first on a first visit', () => {
		const { body } = render(Switcher, {
			props: {
				layout: 'grid',
				choice,
				initial: 'layout',
				onlayout: nothing,
				onchoice: nothing,
				ontry: nothing
			}
		});
		expect(body).toContain('id="switcher-layout"');
		expect(body).toContain('aria-expanded="true"');
		// Start editing stays one press away while a fan is open.
		expect(body).toContain('aria-label="Start editing: Bento"');
		expect(body).not.toContain('Set style');
	});
	it('offers Themes and Customize in the editor, with Done at the end', () => {
		const { body } = render(Switcher, {
			props: {
				layout: 'blank',
				choice,
				initial: 'colors',
				only: ['theme', 'colors'],
				finish: nothing,
				onlayout: nothing,
				onchoice: nothing,
				ontry: nothing
			}
		});
		expect(body).not.toContain('data-fan="layout"');
		expect(body).toContain('data-fan="theme"');
		expect(body).toContain('data-fan="colors"');
		expect(body).toContain('aria-label="Done"');
		expect(body).not.toContain('Cancel');
		expect(body).not.toContain('addEventListener');
	});
});
