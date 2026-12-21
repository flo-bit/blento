import { cardLooks } from '#lib/page/look.ts';
import { color, sameColor } from '#lib/atmo/design.ts';
import {
	fonts,
	resolveTheme,
	contrast,
	rampFor,
	oklchTo8bit,
	type ThemeColor,
	presetTheme,
	resolveFont,
	type FontId,
	type PresetId,
	type Radius,
	type Surface,
	type Density
} from '@atmo-dev/kit/page-theme';
import type { TypeChoices } from '#lib/page/typography.ts';
import type { ButtonLook } from '#lib/page/cards/button/looks.ts';

// Compact authoring notation for paired role colors. Hex values are local constants,
// expanded to integer RGB before going into a theme.
export type Mode = 'light' | 'dark';
export type Swatch = [paper: string, card: string, ink: string, accent: string, secondary?: string];
export const palettes = {
	Signal: {
		light: ['f4f3ef', 'ffffff', '171717', 'f23d21', '1944be'],
		dark: ['191919', '292929', 'fffaf1', 'ff6446', '89adff']
	},
	Ochre: {
		light: ['f1e5c7', 'fff6dc', '382217', 'a2371f', '99621b'],
		dark: ['261e18', '3b2b20', 'ffe9bf', 'eab971', 'ff9672']
	},
	Bonbon: {
		light: ['ffe1ed', 'fff9f9', '4b1451', 'ff91c4', '7746ed'],
		dark: ['301335', '4c1c50', 'ffe9f6', 'ea91e5', 'a39bff']
	},
	Phosphor: {
		light: ['eceee8', 'f8fff8', '0d2f19', '127335'],
		dark: ['0a100f', '101c15', 'abffb8', '57f685']
	},
	Cobalt: {
		light: ['e2edff', 'f5fbff', '153c88', '1343c5', '027d98'],
		dark: ['13399a', '1743aa', 'eef7ff', 'a3e6ff', 'ffe350']
	},
	Apricot: {
		light: ['f7cfad', 'fff6e8', '452427', 'ffe168', 'b83655'],
		dark: ['392125', '492c30', 'ffedd3', 'ffb082', 'ffdd64']
	},
	Voltage: {
		light: ['fcfdf4', 'ffffff', '101010', 'd2ff28', '712cec'],
		dark: ['141318', '242225', 'f9f8ff', 'c6ff32', 'b998ff']
	},
	Marble: {
		light: ['fcfbf8', 'f1f0eb', '242320', '302d28', '934737'],
		dark: ['171717', '242424', 'eeeae5', 'f8f6ef', 'ffa584']
	},
	Ultraviolet: {
		light: ['ece8ff', 'fafaff', '281750', '6540bf', 'c43184'],
		dark: ['100d25', '211e40', 'f7f3ff', 'a089ff', 'ff90cd']
	},
	Riviera: {
		light: ['f8f2dc', 'fffdf4', '133979', 'ffb637', 'cf372c'],
		dark: ['112849', '193759', 'fbeed7', 'ffbc66', 'ff7861']
	},
	Rainbow: {
		light: ['ffd34d', 'ffffff', '1b1b1f', 'ff4f9a', '2f55ee'],
		dark: ['1b1b1f', '302f38', 'ffd34d', 'ff4f9a', '2f55ee']
	},
	// Keep the previous pairs addressable, including in hand-mixed and saved designs.
	Diazo: {
		light: ['b8e3ff', 'e9f8ff', '092866', '0645cc', '005783'],
		dark: ['062580', '0b3599', 'f1fdff', '76eeff', 'ffee91']
	},
	Acid: {
		light: ['d5fa43', 'fffffa', '10100e', '171714', '6036bd'],
		dark: ['131313', '202020', 'dbff53', 'd5fa43', 'b693ff']
	},
	Dusk: {
		light: ['d5ceff', 'f4f3ff', '19143e', '4830aa', 'bc3064'],
		dark: ['0b0921', '241d4d', 'faf3ff', 'ada7ff', 'ff9ca7']
	},
	Zinc: {
		light: ['fafafa', 'ffffff', '18181b', '27272a', '71717a'],
		dark: ['101012', '1d1d20', 'fafafa', 'f4f4f5', 'a1a1aa']
	}
} satisfies Record<string, Record<Mode, Swatch>>;
export type Palette = keyof typeof palettes;
export type Design = TypeChoices & {
	name: string;
	palette: Palette;
	scheme: Mode;
	preset: PresetId;
	heading: FontId;
	body: FontId;
	cardRadius: Radius;
	buttonRadius: Radius;
	surface: Surface;
	density: Density;
	cardLooks: {
		text: 'display' | 'note' | 'quote' | 'code' | 'highlight';
		clock: 'analog' | 'stacked' | 'auto';
		button: ButtonLook;
	};
	weight: 350 | 450 | 550 | 700 | 800 | 900;
	casing?: 'uppercase' | 'lowercase';
	italic?: boolean;
	texture?: 'grain' | 'grid' | 'lines' | 'dots' | 'glow';
	shadow?: 'lift' | 'block' | 'halo';
	rule?: 'double' | 'solid' | 'dashed';
	border?: 1 | 2 | 3;
	outline?: 'ink' | 'muted' | 'subtle' | 'secondary';
};
export const wobbly: Design = {
	name: 'Wobbly',
	palette: 'Rainbow',
	scheme: 'light',
	preset: 'playful-1',
	heading: 'nunito',
	body: 'nunito',
	cardRadius: 'xl',
	buttonRadius: 'full',
	surface: 'elevated',
	shadow: 'lift',
	density: 'normal',
	headingTracking: 'tight',
	weight: 900,
	cardLooks: { text: 'display', clock: 'analog', button: 'pill' }
};

export const designs: Design[] = [
	{
		name: 'Swiss',
		palette: 'Signal',
		scheme: 'light',
		preset: 'classic-1',
		heading: 'geist',
		body: 'geist',
		cardRadius: 'none',
		buttonRadius: 'none',
		surface: 'flat',
		density: 'compact',
		headingTracking: 'tight',
		weight: 800,
		rule: 'solid',
		cardLooks: { text: 'display', clock: 'stacked', button: 'index' }
	},
	{
		name: 'Paperback',
		palette: 'Ochre',
		scheme: 'light',
		preset: 'minimal-1',
		heading: 'source-serif-4',
		body: 'source-serif-4',
		cardRadius: 'sm',
		buttonRadius: 'none',
		surface: 'bordered',
		density: 'spacious',
		headingTracking: 'regular',
		bodyLeading: 'relaxed',
		weight: 550,
		italic: true,
		texture: 'grain',
		border: 1,
		outline: 'muted',
		rule: 'double',
		cardLooks: { text: 'quote', clock: 'analog', button: 'editorial' }
	},
	{
		name: 'Candy',
		palette: 'Bonbon',
		scheme: 'light',
		preset: 'playful-1',
		heading: 'nunito',
		body: 'nunito',
		cardRadius: 'full',
		buttonRadius: 'full',
		surface: 'elevated',
		density: 'normal',
		headingTracking: 'regular',
		weight: 900,
		casing: 'lowercase',
		texture: 'dots',
		shadow: 'block',
		border: 2,
		outline: 'secondary',
		cardLooks: { text: 'display', clock: 'analog', button: 'sticker' }
	},
	{
		name: 'Terminal',
		palette: 'Phosphor',
		scheme: 'dark',
		preset: 'mono-1',
		heading: 'geist-mono',
		body: 'geist-mono',
		cardRadius: 'none',
		buttonRadius: 'none',
		surface: 'bordered',
		density: 'compact',
		headingTracking: 'tight',
		weight: 700,
		casing: 'lowercase',
		bodyLeading: 'relaxed',
		texture: 'lines',
		border: 1,
		outline: 'ink',
		rule: 'dashed',
		cardLooks: { text: 'code', clock: 'auto', button: 'brackets' }
	},
	{
		name: 'Blueprint',
		palette: 'Diazo',
		scheme: 'dark',
		preset: 'mono-1',
		heading: 'geist-mono',
		body: 'geist',
		cardRadius: 'none',
		buttonRadius: 'none',
		surface: 'bordered',
		density: 'normal',
		headingTracking: 'open',
		weight: 550,
		casing: 'uppercase',
		texture: 'grid',
		border: 2,
		outline: 'ink',
		rule: 'double',
		cardLooks: { text: 'display', clock: 'analog', button: 'hairline' }
	},
	{
		name: 'Scrapbook',
		palette: 'Apricot',
		scheme: 'light',
		preset: 'playful-1',
		heading: 'source-serif-4',
		body: 'nunito',
		cardRadius: 'md',
		buttonRadius: 'lg',
		surface: 'elevated',
		density: 'spacious',
		headingTracking: 'tight',
		weight: 900,
		italic: true,
		texture: 'grain',
		border: 3,
		outline: 'muted',
		shadow: 'lift',
		cardLooks: { text: 'note', clock: 'analog', button: 'marker' }
	},
	{
		name: 'Brutalist',
		palette: 'Acid',
		scheme: 'light',
		preset: 'mono-1',
		heading: 'geist',
		body: 'geist-mono',
		cardRadius: 'none',
		buttonRadius: 'none',
		surface: 'elevated',
		density: 'normal',
		headingTracking: 'tight',
		weight: 900,
		casing: 'uppercase',
		border: 3,
		outline: 'ink',
		shadow: 'block',
		cardLooks: { text: 'highlight', clock: 'stacked', button: 'keycap' }
	},
	{
		name: 'Museum',
		palette: 'Marble',
		scheme: 'light',
		preset: 'minimal-1',
		heading: 'source-serif-4',
		body: 'geist',
		cardRadius: 'none',
		buttonRadius: 'none',
		surface: 'flat',
		density: 'spacious',
		headingTracking: 'open',
		weight: 450,
		casing: 'uppercase',
		bodyLeading: 'airy',
		cardLooks: { text: 'display', clock: 'auto', button: 'underline' }
	},
	{
		name: 'Midnight',
		palette: 'Dusk',
		scheme: 'dark',
		preset: 'classic-1',
		heading: 'geist',
		body: 'geist',
		cardRadius: 'xl',
		buttonRadius: 'full',
		surface: 'elevated',
		density: 'normal',
		headingTracking: 'tight',
		weight: 550,
		bodyLeading: 'relaxed',
		texture: 'glow',
		border: 1,
		outline: 'muted',
		shadow: 'halo',
		cardLooks: { text: 'display', clock: 'analog', button: 'satin' }
	},
	{
		name: 'Postcard',
		palette: 'Riviera',
		scheme: 'light',
		preset: 'classic-1',
		heading: 'source-serif-4',
		body: 'geist-mono',
		cardRadius: 'lg',
		buttonRadius: 'sm',
		surface: 'bordered',
		density: 'normal',
		headingTracking: 'regular',
		weight: 800,
		texture: 'dots',
		rule: 'dashed',
		border: 2,
		outline: 'secondary',
		cardLooks: { text: 'display', clock: 'analog', button: 'stamp' }
	},
	wobbly,
	{
		name: 'Minimal',
		palette: 'Zinc',
		scheme: 'light',
		preset: 'classic-1',
		heading: 'geist',
		body: 'geist',
		cardRadius: 'lg',
		buttonRadius: 'md',
		surface: 'bordered',
		density: 'normal',
		headingTracking: 'regular',
		weight: 700,
		outline: 'subtle',
		cardLooks: { text: 'display', clock: 'auto', button: 'classic' }
	}
];
export type ColorRole = 'accent' | 'secondary' | 'base';
export type Choice = {
	design: Design;
	palette: Palette;
	scheme: Mode;
	locked?: boolean;
	overrides?: Partial<Record<ColorRole, ThemeColor>>;
	// Session-only memory for the three Custom swatches, not part of Kit inline data.
	custom?: Partial<Record<ColorRole, ThemeColor>>;
	/** Fine edits made under Customize, written over the theme's own. */
	tweaks?: Tweaks;
};
// Missing means unchanged. Auto explicitly clears an optional type override.
export type Tweaks = { [K in keyof TypeChoices]?: TypeChoices[K] | 'auto' } & Partial<{
	headingFont: FontId;
	bodyFont: FontId;
	cardRadius: Radius;
	buttonRadius: Radius;
	surface: Surface;
}>;
export function suggested(design: Design): Choice {
	return { design, palette: design.palette, scheme: design.scheme };
}
export function withDesign(choice: Choice, design: Design): Choice {
	return choice.locked ? { ...choice, design } : { ...suggested(design), custom: choice.custom };
}
export function hex({ r, g, b }: ThemeColor) {
	return [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');
}
export function ink(fill: string) {
	return contrast(rgb(fill), rgb('000000')) > contrast(rgb(fill), rgb('ffffff'))
		? '000000'
		: 'ffffff';
}
export function swatch({ palette, scheme, overrides }: Choice): Swatch {
	const [paper, panel, text, primary, second] = palettes[palette][scheme];
	const accent = overrides?.accent ? hex(overrides.accent) : primary;
	const secondary = overrides?.secondary ? hex(overrides.secondary) : (second ?? primary);
	if (!overrides?.base) return [paper, panel, text, accent, secondary];
	const { ramp } = rampFor(overrides.base, 'base');
	const step = (index: keyof typeof ramp) => hex(oklchTo8bit(ramp[index]));
	return scheme === 'light'
		? [step(100), step(50), step(950), accent, secondary]
		: [step(900), step(950), step(50), accent, secondary];
}
export function rgb(hex: string) {
	const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
	return { r, g, b };
}
function face(id: FontId) {
	const { family, generic } = fonts[id];
	return { family, generic };
}
export function family(id: FontId) {
	return resolveFont(face(id)).stack;
}

function roles([paper, card, ink, accent, secondary = accent]: Swatch) {
	return {
		paper: rgb(paper),
		card: rgb(card),
		ink: rgb(ink),
		accent: rgb(accent),
		secondary: rgb(secondary)
	};
}

// A legacy or unrecognized theme gets a separate Current position. Just opening
// the picker, or returning to it, must not normalize the stored theme.
export function readChoice(value: unknown, dark: boolean): Choice {
	const theme = (value ?? {}) as Record<string, unknown>;
	const resolved = resolveTheme(theme);
	const scheme = resolved.scheme === 'auto' ? (dark ? 'dark' : 'light') : resolved.scheme;
	const saved = theme.designPalette as Record<string, unknown> | undefined;
	const known = designs.find((d) => d.name === theme.designName);
	const design: Design = known ?? {
		...designs[0],
		name: 'Current',
		scheme,
		heading: resolved.headingFont.id ?? 'geist',
		body: resolved.bodyFont.id ?? 'geist'
	};
	const palette =
		(Object.keys(palettes) as Palette[]).find((p) => p === saved?.name) ?? design.palette;
	const defaults = palettes[palette][saved?.source === 'dark' ? 'dark' : 'light'];
	const overrides: Choice['overrides'] = {};
	for (const role of ['accent', 'base'] as const) {
		const seed = color(resolved[role]);
		if (
			seed &&
			(!saved ||
				saved[role === 'base' ? 'customBase' : 'customAccent'] === true ||
				!sameColor(seed, rgb(defaults[role === 'base' ? 0 : 3])))
		)
			overrides[role] = seed;
	}
	const secondary = color(saved?.secondary);
	if (secondary) overrides.secondary = secondary;
	else if (!saved) overrides.secondary = overrides.accent;
	const mix = Object.keys(overrides).length ? overrides : undefined;
	return {
		design,
		palette,
		scheme,
		locked: !!saved && (saved.locked === true || !!mix),
		overrides: mix,
		custom: mix
	};
}

/** Only replace fields owned by the selected control. In particular a color edit
 * on a tweaked design must not restore its typography or default Looks. */
export function applyChoice(
	value: unknown,
	current: Choice,
	choice: Choice
): Record<string, unknown> {
	const theme = { ...(value as Record<string, unknown>) };
	const { design, palette, scheme, overrides } = choice;
	if (design !== current.design) {
		const {
			preset,
			heading,
			body,
			cardRadius,
			buttonRadius,
			surface,
			density,
			headingTracking,
			bodyLeading,
			weight,
			casing,
			italic,
			texture,
			shadow,
			rule,
			border,
			outline
		} = design;
		Object.assign(theme, presetTheme(preset), {
			designName: design.name,
			headingFont: face(heading),
			bodyFont: face(body),
			cardRadius,
			buttonRadius,
			surface,
			density,
			headingTracking,
			cardLooks: { ...cardLooks(value), ...design.cardLooks },
			designFinish: {
				weight,
				casing: casing ?? 'none',
				italic: !!italic,
				texture: texture ?? 'none',
				shadow: shadow ?? 'none',
				rule: rule ?? 'none',
				border: border ?? 0,
				outline: outline ?? 'ink'
			}
		});
		if (bodyLeading) theme.bodyLeading = bodyLeading;
		else delete theme.bodyLeading;
	}
	for (const [key, tweak] of Object.entries(choice.tweaks ?? {})) {
		if (tweak === 'auto') delete theme[key];
		else theme[key] = key === 'headingFont' || key === 'bodyFont' ? face(tweak as FontId) : tweak;
	}
	// Fine edits alone must not replace a site's own colors or pin its automatic scheme.
	if (
		design === current.design &&
		palette === current.palette &&
		scheme === current.scheme &&
		overrides === current.overrides &&
		choice.locked === current.locked
	)
		return theme;
	const pair = palettes[palette];
	const [paper, , , accent] = pair[scheme];
	Object.assign(theme, {
		scheme,
		base: overrides?.base ?? rgb(paper),
		accent: overrides?.accent ?? rgb(accent),
		designPalette: {
			name: palette,
			source: scheme,
			locked: !!choice.locked,
			customBase: !!overrides?.base,
			customAccent: !!overrides?.accent,
			...(overrides?.secondary && { secondary: overrides.secondary }),
			light: roles(pair.light),
			dark: roles(pair.dark)
		}
	});
	return theme;
}
