/**
 * Thin theme adapter, until the theme package (track B) exists: a stored `page.atmo.theme` in,
 * Kit palette classes and a few CSS variables out. `classic-1` with named colours produces
 * nothing but the two class names, which is exactly what the legacy renderer set.
 */
import type { ThemeView } from './types.ts';

type Color = { r?: unknown; g?: unknown; b?: unknown; name?: unknown };
type Theme = Record<string, unknown>;

/** Palette classes in Kit's theme.css. */
const ACCENTS = new Set(
	'red orange amber yellow lime green emerald teal cyan sky blue indigo violet purple fuchsia pink rose'.split(
		' '
	)
);
const BASES = new Set('gray zinc neutral stone slate mist mauve olive taupe sand sage'.split(' '));

const RADIUS: Record<string, string> = {
	none: '0',
	sm: '0.375rem',
	md: '0.625rem',
	lg: '1rem',
	full: '2.5rem'
};
const FONT: Record<string, string> = {
	serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
	mono: 'var(--blento-font-mono)',
	rounded: 'ui-rounded, "Nunito", "Hiragino Maru Gothic ProN", var(--blento-font-sans)'
};
const SHADES: [number, string][] = [
	[50, 'white 95%'],
	[100, 'white 90%'],
	[200, 'white 78%'],
	[300, 'white 60%'],
	[400, 'white 30%'],
	[500, 'white 0%'],
	[600, 'black 15%'],
	[700, 'black 30%'],
	[800, 'black 45%'],
	[900, 'black 58%'],
	[950, 'black 74%']
];

const channel = (value: unknown) =>
	typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 255;

/** A ramp around a seed colour, for colours without a palette name. */
export function ramp(role: 'accent' | 'base', color: Color): string {
	if (!channel(color.r) || !channel(color.g) || !channel(color.b)) return '';
	const seed = `rgb(${color.r} ${color.g} ${color.b})`;
	return SHADES.map(
		([shade, mix]) => `--${role}-${shade}:color-mix(in oklch,${seed},${mix});`
	).join('');
}

const named = (color: unknown, names: Set<string>): string | undefined => {
	const name = (color as Color | undefined)?.name;
	return typeof name === 'string' && names.has(name) ? name : undefined;
};

/** Site theme with the page's fields replacing the site's, field by field. */
export function resolveTheme(site: unknown, page?: unknown): ThemeView {
	const theme: Theme = { ...(site as Theme | undefined), ...(page as Theme | undefined) };
	const accent = named(theme.accent, ACCENTS);
	const base = named(theme.base, BASES);
	let style = '';
	if (!accent && theme.accent) style += ramp('accent', theme.accent as Color);
	if (!base && theme.base) style += ramp('base', theme.base as Color);
	const radius = RADIUS[String(theme.cardRadius)];
	if (radius) style += `--blento-radius-card:${radius};`;
	const body = FONT[String((theme.bodyFont as { generic?: unknown } | undefined)?.generic)];
	if (body) style += `font-family:${body};`;
	if (theme.surface === 'elevated') {
		style += '--blento-shadow-card:0 1px 3px rgb(0 0 0 / 0.1),0 8px 24px rgb(0 0 0 / 0.06);';
	}
	return {
		accent: accent ?? (style.includes('--accent-') ? undefined : 'pink'),
		base: base ?? (style.includes('--base-') ? undefined : 'stone'),
		scheme: theme.scheme === 'light' || theme.scheme === 'dark' ? theme.scheme : undefined,
		style
	};
}

/** A node's own colour: a palette class name, or inline variables. */
export function nodeColor(color: unknown): { name?: string; style?: string } {
	const name = named(color, ACCENTS);
	if (name) return { name };
	const style = color ? ramp('accent', color as Color) : '';
	return style ? { style } : {};
}
