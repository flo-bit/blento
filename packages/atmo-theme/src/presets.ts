/**
 * Presets. A preset supplies the stored vocabulary values a site gets when it picks the preset,
 * and the part of the look the vocabulary cannot express: which step of the two ramps each role
 * uses in light and in dark, shadows, weights.
 *
 * Colour values are references into the ramps: `base-200`, `accent-400`, with an optional opacity
 * in percent (`base-200/50`), or `white`, `black`, `transparent`. A fixed palette shade is written
 * with the palette's name (`neutral-700`): it does not follow the site's colours.
 */
import type { Generic } from './fonts.ts';

export type Scheme = 'auto' | 'light' | 'dark';
export type Radius = 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
export type Surface = 'flat' | 'bordered' | 'elevated';
export type Density = 'compact' | 'normal' | 'spacious';

export const SCHEMES: readonly Scheme[] = ['auto', 'light', 'dark'];
export const RADII: readonly Radius[] = ['none', 'sm', 'md', 'lg', 'xl', 'full'];
export const SURFACES: readonly Surface[] = ['flat', 'bordered', 'elevated'];
export const DENSITIES: readonly Density[] = ['compact', 'normal', 'spacious'];

/** The colour roles. Each becomes `--theme-<kebab-name>`. */
export interface ColorTokens {
	/** Page background. */
	pageBg: string;
	/** Text on the page. */
	text: string;
	/** Secondary text on the page (profile description). */
	textMuted: string;
	/** Links in running text on the page. */
	link: string;
	/** Dividers and input borders on the page. */
	border: string;

	/** Card with the `default`/`base` surface. A `transparent` card uses the same text colours. */
	cardBg: string;
	/** Titles and plain text. */
	cardText: string;
	/** Headings and bold text inside rich text. */
	cardHeading: string;
	/** Paragraphs of rich text. */
	cardBody: string;
	cardTextMuted: string;
	/** Links in rich text, and small accent-coloured text (a link's host name). */
	cardLink: string;
	cardBorder: string;
	/** A box inside a card (the tile behind a link's icon). */
	cardInsetBg: string;
	cardInsetBorder: string;

	/** Card with the `accent` surface, also a card with its own colour. Same roles. */
	cardAccentBg: string;
	cardAccentText: string;
	cardAccentHeading: string;
	cardAccentBody: string;
	cardAccentTextMuted: string;
	cardAccentLink: string;
	cardAccentBorder: string;
	cardAccentInsetBg: string;
	cardAccentInsetBorder: string;

	/** The label chip on a card (often over an image). */
	labelBg: string;
	labelText: string;
	cardAccentLabelBg: string;
	cardAccentLabelText: string;
	/** The fade behind a title that sits on a picture. The title uses the card's text colour. */
	overlayBg: string;
	buttonBg: string;
	buttonText: string;
	buttonBorder: string;
	avatarBorder: string;
	/** A complete `box-shadow` value; colour references in braces: `0 4px 0 {accent-300}`. */
	cardShadow: string;
}

/** Values that are the same in both schemes. Each becomes `--theme-<kebab-name>`. */
export interface SharedTokens {
	fontBody: string;
	fontHeading: string;
	fontMono: string;
	/** Profile name and card titles. */
	titleWeight: string;
	/** Section headings and buttons. */
	headingWeight: string;
	cardRadius: string;
	buttonRadius: string;
	/** The label chip and other small boxes inside a card. */
	labelRadius: string;
	avatarRadius: string;
	cardBorderWidth: string;
	buttonBorderWidth: string;
	/** Space around a card, on a narrow and on a wide grid. The gap between cards is twice this. */
	cardMargin: string;
	cardMarginWide: string;
	/** Inner padding of a card with text. */
	cardPadding: string;
}

export interface PresetValues {
	bodyFont: { family: string; generic: Generic };
	headingFont: { family: string; generic: Generic };
	cardRadius: Radius;
	buttonRadius: Radius;
	surface: Surface;
	density: Density;
}

export interface Look {
	light: Partial<ColorTokens>;
	dark: Partial<ColorTokens>;
	shared?: Partial<SharedTokens>;
}

export interface Preset {
	id: string;
	/** Display name for a theme picker. */
	name: string;
	/** What the editor stores next to the preset id. */
	values: PresetValues;
	/** Overrides of the generic look, for every surface style and then for one. */
	look: Look;
	surfaces?: Partial<Record<Surface, Look>>;
}

export const CARD_RADIUS: Record<Radius, string> = {
	none: '0px',
	sm: '0.375rem',
	md: '0.75rem',
	lg: '1rem',
	xl: '1.5rem',
	full: '2.5rem'
};
export const BUTTON_RADIUS: Record<Radius, string> = {
	none: '0px',
	sm: '0.25rem',
	md: '0.5rem',
	lg: '0.75rem',
	xl: '1rem',
	full: '9999px'
};
/** Half the card radius, so a chip in a card's corner follows the corner. */
export const LABEL_RADIUS: Record<Radius, string> = {
	none: '0px',
	sm: '0.1875rem',
	md: '0.375rem',
	lg: '0.5rem',
	xl: '0.75rem',
	full: '1.25rem'
};
/** Card margin in px (narrow, wide) and card padding. */
export const DENSITY: Record<Density, { margin: number; marginWide: number; padding: string }> = {
	compact: { margin: 6, marginWide: 8, padding: '0.75rem' },
	normal: { margin: 12, marginWide: 16, padding: '1rem' },
	spacious: { margin: 16, marginWide: 24, padding: '1.5rem' }
};

const NO_SHADOW = '0 0 #0000';

/**
 * The generic look: today's Blento. Every preset starts here. `flat` is what Blento renders;
 * `bordered` and `elevated` are the same look with the other two surface styles.
 */
export const genericLook: Look = {
	light: {
		pageBg: 'base-50',
		text: 'base-950',
		textMuted: 'base-600',
		link: 'accent-500',
		border: 'base-300',
		cardBg: 'base-200/50',
		cardText: 'base-900',
		// Blento's rich text uses Tailwind Typography's fixed `neutral` greys, whatever the base.
		cardHeading: 'neutral-900',
		cardBody: 'neutral-700',
		cardTextMuted: 'base-500',
		cardLink: 'accent-600',
		cardBorder: 'base-300',
		cardInsetBg: 'base-100',
		cardInsetBorder: 'base-300',
		cardAccentBg: 'accent-400',
		cardAccentText: 'base-900',
		cardAccentHeading: 'neutral-900',
		cardAccentBody: 'base-900',
		cardAccentTextMuted: 'base-800',
		cardAccentLink: 'accent-950',
		cardAccentBorder: 'accent-500',
		cardAccentInsetBg: 'accent-100/50',
		cardAccentInsetBorder: 'accent-200',
		labelBg: 'base-200/50',
		labelText: 'base-900',
		cardAccentLabelBg: 'base-200/50',
		cardAccentLabelText: 'base-900',
		overlayBg: 'base-50/90',
		buttonBg: 'accent-400',
		buttonText: 'base-950',
		buttonBorder: 'accent-500',
		avatarBorder: 'base-400',
		cardShadow: NO_SHADOW
	},
	dark: {
		pageBg: 'base-900',
		text: 'base-50',
		textMuted: 'base-400',
		link: 'accent-500',
		border: 'base-700',
		cardBg: 'base-950/50',
		cardText: 'base-50',
		cardHeading: 'white',
		cardBody: 'neutral-300',
		cardTextMuted: 'base-400',
		cardLink: 'accent-400',
		cardBorder: 'base-700',
		cardInsetBg: 'base-900',
		cardInsetBorder: 'base-800',
		// An accent card looks the same in both schemes, one step stronger in dark.
		cardAccentBg: 'accent-500',
		cardAccentText: 'base-900',
		cardAccentHeading: 'neutral-900',
		cardAccentBody: 'base-900',
		cardAccentTextMuted: 'base-800',
		cardAccentLink: 'accent-950',
		cardAccentBorder: 'accent-400',
		cardAccentInsetBg: 'accent-100/50',
		cardAccentInsetBorder: 'accent-200',
		labelBg: 'base-900/50',
		labelText: 'base-50',
		cardAccentLabelBg: 'base-200/50',
		cardAccentLabelText: 'base-900',
		overlayBg: 'base-950/90',
		buttonBg: 'accent-500',
		buttonText: 'base-950',
		buttonBorder: 'accent-400',
		avatarBorder: 'base-800',
		cardShadow: NO_SHADOW
	},
	shared: {
		titleWeight: '700',
		headingWeight: '600',
		avatarRadius: '9999px',
		cardBorderWidth: '0px',
		buttonBorderWidth: '0px'
	}
};

export const genericSurfaces: Record<Surface, Look> = {
	flat: { light: {}, dark: {} },
	bordered: {
		light: { cardBg: 'transparent' },
		dark: { cardBg: 'transparent' },
		shared: { cardBorderWidth: '1px' }
	},
	elevated: {
		light: {
			pageBg: 'base-100',
			cardBg: 'white',
			cardShadow: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)'
		},
		dark: {
			pageBg: 'base-950',
			cardBg: 'base-800',
			cardShadow: '0 1px 3px 0 rgb(0 0 0 / 0.4), 0 1px 2px -1px rgb(0 0 0 / 0.4)'
		}
	}
};

/** Today's Blento look, unchanged. */
const classic: Preset = {
	id: 'classic-1',
	name: 'Classic',
	values: {
		bodyFont: { family: 'Geist', generic: 'sans' },
		headingFont: { family: 'Geist', generic: 'sans' },
		cardRadius: 'xl',
		buttonRadius: 'xl',
		surface: 'flat',
		density: 'normal'
	},
	look: { light: {}, dark: {} }
};

/** Editorial: serif headings, no card backgrounds, a lot of space, small radii. */
const minimal: Preset = {
	id: 'minimal-1',
	name: 'Minimal',
	values: {
		bodyFont: { family: 'Geist', generic: 'sans' },
		headingFont: { family: 'Source Serif 4', generic: 'serif' },
		cardRadius: 'sm',
		buttonRadius: 'sm',
		surface: 'flat',
		density: 'spacious'
	},
	look: {
		light: {
			pageBg: 'white',
			link: 'accent-700',
			cardHeading: 'base-950',
			cardBody: 'base-700',
			cardTextMuted: 'base-600',
			cardLink: 'accent-700',
			cardInsetBg: 'base-100',
			cardInsetBorder: 'base-200',
			cardAccentBg: 'accent-100',
			cardAccentText: 'accent-950',
			cardAccentHeading: 'accent-950',
			cardAccentBody: 'accent-950',
			cardAccentTextMuted: 'accent-900',
			cardAccentLink: 'accent-900',
			cardAccentBorder: 'accent-300',
			cardAccentInsetBg: 'white/60',
			cardAccentInsetBorder: 'accent-200',
			labelBg: 'white/80',
			cardAccentLabelBg: 'white/80',
			cardAccentLabelText: 'base-950',
			buttonBg: 'base-900',
			buttonText: 'base-50',
			buttonBorder: 'base-900',
			avatarBorder: 'base-200'
		},
		dark: {
			pageBg: 'base-950',
			link: 'accent-300',
			cardHeading: 'base-50',
			cardBody: 'base-300',
			cardLink: 'accent-300',
			cardInsetBg: 'base-900',
			cardInsetBorder: 'base-800',
			cardAccentBg: 'accent-950',
			cardAccentText: 'accent-100',
			cardAccentHeading: 'accent-50',
			cardAccentBody: 'accent-100',
			cardAccentTextMuted: 'accent-200',
			cardAccentLink: 'accent-200',
			cardAccentBorder: 'accent-800',
			cardAccentInsetBg: 'black/30',
			cardAccentInsetBorder: 'accent-900',
			labelBg: 'base-950/80',
			cardAccentLabelBg: 'base-950/80',
			cardAccentLabelText: 'base-50',
			buttonBg: 'base-100',
			buttonText: 'base-950',
			buttonBorder: 'base-100',
			avatarBorder: 'base-800'
		},
		shared: { titleWeight: '600', headingWeight: '600' }
	},
	surfaces: {
		flat: { light: { cardBg: 'transparent' }, dark: { cardBg: 'transparent' } },
		bordered: { light: { cardBorder: 'base-200' }, dark: { cardBorder: 'base-800' } },
		elevated: { light: { pageBg: 'base-50' }, dark: { cardBg: 'base-900' } }
	}
};

/** Rounded type, very round corners, cards tinted with the accent on a solid offset shadow. */
const playful: Preset = {
	id: 'playful-1',
	name: 'Playful',
	values: {
		bodyFont: { family: 'Nunito', generic: 'rounded' },
		headingFont: { family: 'Nunito', generic: 'rounded' },
		cardRadius: 'full',
		buttonRadius: 'full',
		surface: 'elevated',
		density: 'normal'
	},
	look: {
		light: {
			pageBg: 'accent-50',
			textMuted: 'base-700',
			link: 'accent-800',
			border: 'accent-300',
			cardBg: 'accent-100',
			cardText: 'base-950',
			cardHeading: 'base-950',
			cardBody: 'base-800',
			cardTextMuted: 'base-700',
			cardLink: 'accent-800',
			cardBorder: 'accent-300',
			cardInsetBg: 'white/70',
			cardInsetBorder: 'accent-200',
			cardAccentBg: 'accent-300',
			cardAccentText: 'base-950',
			cardAccentHeading: 'base-950',
			cardAccentBody: 'base-950',
			cardAccentTextMuted: 'base-900',
			cardAccentLink: 'accent-950',
			cardAccentBorder: 'accent-500',
			cardAccentInsetBg: 'white/50',
			cardAccentInsetBorder: 'accent-400',
			labelBg: 'white/80',
			labelText: 'base-950',
			cardAccentLabelBg: 'white/80',
			cardAccentLabelText: 'base-950',
			buttonBg: 'accent-300',
			buttonText: 'base-950',
			buttonBorder: 'accent-500',
			avatarBorder: 'accent-300'
		},
		dark: {
			pageBg: 'base-950',
			textMuted: 'base-300',
			link: 'accent-300',
			border: 'accent-800',
			cardBg: 'accent-950',
			cardText: 'base-50',
			cardHeading: 'white',
			cardBody: 'base-200',
			cardTextMuted: 'base-300',
			cardLink: 'accent-300',
			cardBorder: 'accent-800',
			cardInsetBg: 'black/30',
			cardInsetBorder: 'accent-900',
			cardAccentBg: 'accent-300',
			cardAccentText: 'base-950',
			cardAccentHeading: 'base-950',
			cardAccentBody: 'base-950',
			cardAccentTextMuted: 'base-900',
			cardAccentLink: 'accent-950',
			cardAccentBorder: 'accent-500',
			cardAccentInsetBg: 'white/50',
			cardAccentInsetBorder: 'accent-400',
			labelBg: 'base-950/80',
			cardAccentLabelBg: 'white/80',
			cardAccentLabelText: 'base-950',
			buttonBg: 'accent-300',
			buttonText: 'base-950',
			buttonBorder: 'accent-500',
			avatarBorder: 'accent-700'
		},
		shared: { titleWeight: '800', headingWeight: '800' }
	},
	surfaces: {
		elevated: {
			light: { cardShadow: '0 5px 0 0 {accent-300}' },
			dark: { cardShadow: '0 5px 0 0 {accent-800}' }
		},
		bordered: { light: { cardBg: 'accent-50' }, dark: { cardBg: 'base-950' } }
	}
};

/** Monospace, square, hairline borders in the text colour. */
const mono: Preset = {
	id: 'mono-1',
	name: 'Mono',
	values: {
		bodyFont: { family: 'Geist Mono', generic: 'mono' },
		headingFont: { family: 'Geist Mono', generic: 'mono' },
		cardRadius: 'none',
		buttonRadius: 'none',
		surface: 'bordered',
		density: 'compact'
	},
	look: {
		light: {
			link: 'accent-700',
			border: 'base-900',
			cardText: 'base-950',
			cardHeading: 'base-950',
			cardBody: 'base-800',
			cardTextMuted: 'base-600',
			cardLink: 'accent-800',
			cardBorder: 'base-900',
			cardInsetBg: 'base-50',
			cardInsetBorder: 'base-900',
			cardAccentBg: 'accent-300',
			cardAccentText: 'base-950',
			cardAccentHeading: 'base-950',
			cardAccentBody: 'base-950',
			cardAccentTextMuted: 'base-900',
			cardAccentBorder: 'base-900',
			cardAccentInsetBg: 'accent-100',
			cardAccentInsetBorder: 'base-900',
			labelBg: 'base-50',
			labelText: 'base-950',
			cardAccentLabelBg: 'base-50',
			cardAccentLabelText: 'base-950',
			buttonBg: 'base-950',
			buttonText: 'base-50',
			buttonBorder: 'base-950',
			avatarBorder: 'base-900'
		},
		dark: {
			pageBg: 'base-950',
			link: 'accent-300',
			border: 'base-300',
			cardHeading: 'base-50',
			cardBody: 'base-200',
			cardLink: 'accent-300',
			cardBorder: 'base-300',
			cardInsetBg: 'base-950',
			cardInsetBorder: 'base-300',
			cardAccentBg: 'accent-300',
			cardAccentText: 'base-950',
			cardAccentHeading: 'base-950',
			cardAccentBody: 'base-950',
			cardAccentTextMuted: 'base-900',
			cardAccentBorder: 'base-300',
			cardAccentInsetBg: 'accent-100',
			cardAccentInsetBorder: 'base-900',
			labelBg: 'base-950',
			cardAccentLabelBg: 'base-50',
			cardAccentLabelText: 'base-950',
			buttonBg: 'base-50',
			buttonText: 'base-950',
			buttonBorder: 'base-50',
			avatarBorder: 'base-300'
		},
		shared: {
			titleWeight: '600',
			headingWeight: '600',
			avatarRadius: '0px',
			buttonBorderWidth: '1px'
		}
	},
	surfaces: {
		flat: { light: { cardBg: 'base-100' }, dark: { cardBg: 'base-900' } },
		elevated: {
			light: { pageBg: 'base-50', cardBg: 'base-50', cardShadow: '4px 4px 0 0 {base-900}' },
			dark: { pageBg: 'base-950', cardBg: 'base-950', cardShadow: '4px 4px 0 0 {base-300}' },
			shared: { cardBorderWidth: '1px' }
		}
	}
};

export const presets = {
	'classic-1': classic,
	'minimal-1': minimal,
	'playful-1': playful,
	'mono-1': mono
} as const satisfies Record<string, Preset>;

export type PresetId = keyof typeof presets;
export const presetIds = Object.keys(presets) as PresetId[];
/** What a site without a theme gets. */
export const DEFAULT_PRESET: PresetId = 'classic-1';

export function isPresetId(value: unknown): value is PresetId {
	return typeof value === 'string' && Object.hasOwn(presets, value);
}
