/** The palette's accent and secondary, made readable as text. Fills use the colors as picked. */
import { contrast } from '@atmo-dev/kit/page-theme';
import { hex, ink, rgb, swatch, type Choice, type Mode } from '#lib/page-editor/design/catalog.ts';

const AA = 4.5;

/** The color itself where it reads on every given paper, else the least of the ink that does. */
export function readable(color: string, text: string, papers: string[]): string {
	const from = rgb(color);
	const to = rgb(text);
	const blend = (a: number, b: number, step: number) => Math.round(a + ((b - a) * step) / 20);
	for (let step = 0; step < 20; step++) {
		const mixed = {
			r: blend(from.r, to.r, step),
			g: blend(from.g, to.g, step),
			b: blend(from.b, to.b, step)
		};
		if (papers.every((paper) => contrast(mixed, rgb(paper)) >= AA)) return hex(mixed);
	}
	return text;
}

/** What preview-palette.css paints with, for one of the two modes. */
export function paletteRoles(choice: Choice, scheme: Mode) {
	const [paper, panel, , accent, secondary = accent] = swatch({ ...choice, scheme });
	const papers = [paper, panel];
	// Midnight's two washes peak at 9%. Small type must read over either, not just bare paper.
	if (choice.design.texture === 'glow') {
		const base = rgb(paper);
		for (const color of [accent, secondary]) {
			const tint = rgb(color);
			const wash = (k: keyof typeof base) => Math.round(base[k] * 0.91 + tint[k] * 0.09);
			papers.push(hex({ r: wash('r'), g: wash('g'), b: wash('b') }));
		}
	}
	// A neutral shade or tint preserves hue. Mixing into the palette's body ink can turn
	// a blue custom color gray on a page with golden lettering, for example.
	const read = (color: string) => readable(color, ink(paper), papers);
	return {
		'--home-accent-ink': `#${read(accent)}`,
		'--home-secondary-ink': `#${read(secondary)}`,
		'--home-on-secondary': `#${ink(secondary)}`
	};
}

/** Both modes; dark follows `.dark` on the root, as the rest of the preview's theme does. */
export function paletteCss(choice: Choice, scope: string) {
	const rule = (mode: Mode, selector: string) =>
		`${selector} {${Object.entries(paletteRoles(choice, mode))
			.map(([name, value]) => `${name}: ${value};`)
			.join('')}}`;
	return `${rule('light', scope)}\n${rule('dark', `.dark ${scope}`)}`;
}
