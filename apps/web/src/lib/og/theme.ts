/**
 * The site's look for a share card: the colours, type, corners and texture the published page
 * uses, flattened to plain values the card renderer can draw. Light unless the site is dark only:
 * link previews are mostly shown on light surfaces.
 */
import {
	composite,
	contrast,
	mergeTheme,
	oklchTo8bit,
	resolveTheme,
	tokenColor,
	type FontId,
	type Rgb,
	type ThemeInput
} from '@atmo-dev/kit/page-theme';
import { designColors } from '#lib/atmo/design.ts';
import { miniFinish, pixels, type MiniFinish } from '#lib/page/cards/miniature-style.ts';

export type Texture = 'grid' | 'dots' | 'lines' | 'grain' | 'glow';
export interface ShareTheme {
	dark: boolean;
	paper: string;
	panel: string;
	ink: string;
	muted: string;
	accent: string;
	onAccent: string;
	secondary: string;
	/** Faint ink for rules and textures. */
	faint: string;
	heading: FontId;
	body: FontId;
	headingWeight: number;
	/** Card corner at the card's scale, in px. */
	radius: number;
	/** Picture corner: 0 for square avatars, else round. */
	avatarRound: boolean;
	grid: { margin: number; wide: number; radius: number; rule?: string };
	finish: MiniFinish;
	border: number;
	shadow?: 'block' | 'lift';
	texture?: Texture;
	scrapbook?: boolean;
	casing?: 'uppercase' | 'lowercase';
	italic?: boolean;
}

type Data = Record<string, unknown>;
const obj = (value: unknown): Data =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
const css = ({ r, g, b }: Rgb) =>
	`#${[r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
const white = { r: 255, g: 255, b: 255 },
	black = { r: 0, g: 0, b: 0 };
/** The theme's corners are for a ~360px card; a share card's tiles are bigger. */
const RADIUS = { none: 0, sm: 8, md: 14, lg: 20, xl: 28, full: 44 } as const;
const TEXTURES: Texture[] = ['grid', 'dots', 'lines', 'grain', 'glow'];

export function shareTheme(siteTheme: unknown, pageTheme?: unknown): ShareTheme {
	const theme = resolveTheme(siteTheme as ThemeInput, pageTheme as ThemeInput);
	const merged = mergeTheme(siteTheme as ThemeInput, pageTheme as ThemeInput) as Data;
	const dark = theme.scheme === 'dark';
	const mode = dark ? 'dark' : 'light';
	const solid = (token: Parameters<typeof tokenColor>[2], under: Rgb) => {
		const c = tokenColor(theme, mode, token);
		return composite(c, c.a, under);
	};
	let paper = solid('pageBg', dark ? black : white);
	let ink = solid('text', paper);
	let muted = solid('textMuted', paper);
	let panel = solid('cardBg', paper);
	// A transparent card on the page reads as no card at all: give tiles a faint ink tint.
	if (contrast(panel, paper) < 1.06) panel = composite(ink, dark ? 0.08 : 0.05, paper);
	// The accent itself, not a preset's card tint (pale in Minimal, near black in its dark mode).
	let accent: Rgb = oklchTo8bit(theme.accent.ramp[dark ? 400 : 500]);
	let secondary: Rgb = accent;

	// Advanced designs store their own paired role colours (`designPalette`, see design.ts).
	const colors = designColors(obj(merged.designPalette), theme, mode);
	if (colors) {
		({ paper, card: panel, ink, accent, secondary } = colors);
		muted = composite(ink, 0.68, paper);
	}
	const onAccent = contrast(black, accent) > contrast(white, accent) ? black : white;

	const finish = obj(merged.designFinish);
	const weight = Number(finish.weight);
	const shared = theme.tokens.shared;
	const texture = TEXTURES.find((t) => t === finish.texture);
	const shadow =
		(!merged.designName || theme.surface === 'elevated') &&
		(finish.shadow === 'block' || finish.shadow === 'lift')
			? finish.shadow
			: undefined;
	const label = tokenColor(theme, mode, 'labelBg');
	return {
		dark,
		paper: css(paper),
		panel: css(panel),
		ink: css(ink),
		muted: css(muted),
		accent: css(accent),
		onAccent: css(onAccent),
		secondary: css(secondary),
		faint: css(composite(ink, 0.12, paper)),
		heading: theme.headingFont.id,
		body: theme.bodyFont.id,
		headingWeight:
			Number.isInteger(weight) && weight >= 100 && weight <= 900
				? weight
				: Number(shared.titleWeight) || 700,
		radius: RADIUS[theme.cardRadius],
		avatarRound: shared.avatarRadius !== '0px',
		finish: miniFinish({
			ink: css(ink),
			secondary: css(secondary),
			outline: finish.outline,
			rule: finish.rule,
			texture,
			buttonRadius: shared.buttonRadius,
			labelRadius: shared.labelRadius,
			labelBg: `rgba(${label.r},${label.g},${label.b},${label.a})`,
			labelText: css(tokenColor(theme, mode, 'labelText')),
			padding: shared.cardPadding
		}),
		grid: {
			margin: pixels(shared.cardMargin),
			wide: pixels(shared.cardMarginWide),
			radius: pixels(shared.cardRadius),
			rule: ['solid', 'double', 'dashed'].find((value) => finish.rule === value)
		},
		border:
			theme.surface === 'flat' && merged.designName
				? 0
				: ([1, 2, 3].find((n) => n === finish.border) ?? (theme.surface === 'bordered' ? 1 : 0)),
		...(shadow && { shadow }),
		...(texture && { texture }),
		...(merged.designName === 'Scrapbook' && shadow === 'lift' && { scrapbook: true }),
		...(finish.casing === 'uppercase' || finish.casing === 'lowercase'
			? { casing: finish.casing }
			: {}),
		...(finish.italic === true && { italic: true })
	};
}
