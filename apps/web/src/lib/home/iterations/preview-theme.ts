/** A homepage choice as the theme a page stores. */
import {
	applyChoice,
	readChoice,
	type Choice,
	type Mode
} from '#lib/page-editor/design/catalog.ts';

/** From an empty theme, so the first design is written out in full like any later one. Light and
 * dark both stay in it; `source` only says which of the two the stored seeds come from. */
export const storedTheme = (choice: Choice, source: Mode = 'light') => ({
	...applyChoice({}, readChoice({}, false), { ...choice, scheme: source }),
	scheme: 'auto'
});
