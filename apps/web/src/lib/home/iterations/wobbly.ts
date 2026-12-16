/**
 * Wobbly, a theme that draws each homepage layout in its own way. For now it lives only here: its fields are
 * ones the editor's catalog knows, and what the catalog has no field for is in wobbly.css.
 */
import {
	designs,
	ink,
	swatch,
	type Choice,
	type Design,
	type Mode
} from '#lib/page-editor/design/catalog.ts';

export const wobbly: Design = {
	name: 'Wobbly',
	palette: 'Rainbow',
	scheme: 'light',
	preset: 'playful-1',
	heading: 'nunito',
	body: 'nunito',
	cardRadius: 'xl',
	buttonRadius: 'full',
	surface: 'flat',
	density: 'normal',
	headingTracking: 'tight',
	weight: 900,
	cardLooks: { text: 'display', clock: 'analog', button: 'pill' }
};

/** The homepage's themes: the editor's, with Wobbly second. The first one stays the default. */
export const homeDesigns: Design[] = [designs[0], wobbly, ...designs.slice(1)];

/**
 * The dots on the third and fourth pill of Links. Rainbow has the mint and orange of the Links
 * cover; any other color in their place, picked or from a palette, brings its own pair.
 */
export function pillCss(choice: Choice, scope: string) {
	const rule = (scheme: Mode, selector: string) => {
		const [, , , accent, secondary = accent] = swatch({ ...choice, scheme });
		const rainbow = choice.palette === 'Rainbow' && !choice.overrides;
		const [third, fourth] = rainbow ? ['8fe3c4', 'ff6f3c'] : [accent, secondary];
		return `${selector} {--dot-3: #${third}; --mark-3: #${ink(third)}; --dot-4: #${fourth}; --mark-4: #${ink(fourth)};}`;
	};
	return `${rule('light', scope)}\n${rule('dark', `.dark ${scope}`)}`;
}
