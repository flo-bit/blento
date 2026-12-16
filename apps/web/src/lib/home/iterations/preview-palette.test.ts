import { contrast } from '@atmo-dev/kit/page-theme';
import { describe, expect, it } from 'vitest';
import { designs, rgb, suggested, swatch, type Choice } from '#lib/page-editor/design/catalog.ts';
import { paletteNames, pickColor, pickPalette } from './preview-choice.ts';
import { paletteCss, paletteRoles, readable } from './preview-palette.ts';

const start = suggested(designs[0]);
const choices: [string, Choice][] = [
	...paletteNames.map((name): [string, Choice] => [name, pickPalette(start, name)]),
	...(['base', 'accent', 'secondary'] as const).flatMap((role) =>
		['000000', 'ffffff', '808080', 'ffff00'].map((color): [string, Choice] => [
			`${role} ${color}`,
			pickColor(start, role, rgb(color))
		])
	)
];

describe('palette text colors', () => {
	it.each(choices)('are readable on the page and on cards: %s', (_, choice) => {
		for (const scheme of ['light', 'dark'] as const) {
			const [paper, panel, , , secondary] = swatch({ ...choice, scheme });
			const roles = paletteRoles(choice, scheme);
			for (const surface of [paper, panel])
				for (const role of ['--home-accent-ink', '--home-secondary-ink'] as const)
					expect(contrast(rgb(roles[role].slice(1)), rgb(surface))).toBeGreaterThanOrEqual(4.5);
			expect(
				contrast(rgb(roles['--home-on-secondary'].slice(1)), rgb(secondary!))
			).toBeGreaterThanOrEqual(4.5);
		}
	});
	it('stay as picked where they already read', () => {
		const roles = paletteRoles(pickPalette(start, 'Ultraviolet'), 'dark');
		expect(roles).toMatchObject({
			'--home-accent-ink': '#a089ff',
			'--home-secondary-ink': '#ff90cd'
		});
		expect(readable('ffe168', '452427', ['f7cfad'])).not.toBe('ffe168');
	});
	it('keeps the hue of custom lettering instead of mixing in a contrasting body color', () => {
		const choice = pickColor(pickPalette(start, 'Rainbow'), 'secondary', rgb('0000ff'));
		const { r, g, b } = rgb(paletteRoles(choice, 'dark')['--home-secondary-ink'].slice(1));
		expect(r).toBe(g);
		expect(b).toBe(255);
	});
	it('keeps small type readable even at the brightest part of Midnight’s wash', () => {
		const midnight = designs.find((design) => design.name === 'Midnight')!;
		const choice = pickColor(
			pickColor(pickPalette(suggested(midnight), 'Signal'), 'secondary', rgb('ffffff')),
			'accent',
			rgb('909090')
		);
		// White at 9% opacity over Signal’s #191919 paper.
		const roles = paletteRoles(choice, 'dark');
		expect(
			contrast(rgb(roles['--home-accent-ink'].slice(1)), rgb('2e2e2e'))
		).toBeGreaterThanOrEqual(4.5);
		expect(roles['--home-on-secondary']).toBe('#000000');
	});
	it('come in light and dark', () => {
		const css = paletteCss(pickPalette(start, 'Voltage'), '[x]');
		expect(css).toMatch(/^\[x\] \{--home-accent-ink: #\w{6};.*\n\.dark \[x\] \{--home-accent-ink/);
	});
});
