/**
 * The site's look: `page.atmo.site` `theme`, read and written by the theme picker. A look is a
 * preset plus the two colours and the light/dark behaviour. It is the site's: a page's own theme
 * (an older subpage's accent) is kept as stored and not edited here. Every change touches only
 * `site.theme`; fields this editor does not know are kept. Pure: no network, no clock.
 */
import {
	SCHEMES,
	isPresetId,
	paletteName,
	presetTheme,
	presets,
	type PaletteName,
	type PresetId,
	type Scheme,
	type ThemeColor
} from '@atmo-dev/kit/page-theme';
import { toColor } from '@atmo-dev/kit/page';
import type { EditorDoc } from './tree.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};

export interface Look {
	/** Undefined for an id this renderer does not know (drawn with the generic look). */
	preset?: PresetId;
	/** Palette names; undefined for a colour without one (a hex accent). */
	accent?: PaletteName;
	base?: PaletteName;
	scheme: Scheme;
}

export const PRESETS = Object.values(presets).map((preset) => ({
	id: preset.id as PresetId,
	name: preset.name
}));

export const SCHEME_OPTIONS = [
	{ value: 'auto', label: 'Auto' },
	{ value: 'light', label: 'Light' },
	{ value: 'dark', label: 'Dark' }
] as const satisfies readonly { value: Scheme; label: string }[];

const colorName = (value: unknown) => paletteName(obj(value).name);

export function readLook(doc: EditorDoc): Look {
	const theme = obj(doc.site.value.theme);
	const preset = theme.preset === undefined ? 'classic-1' : theme.preset;
	return {
		preset: isPresetId(preset) ? preset : undefined,
		accent: theme.accent === undefined ? 'pink' : colorName(theme.accent),
		base: theme.base === undefined ? 'stone' : colorName(theme.base),
		scheme: SCHEMES.includes(theme.scheme as Scheme) ? (theme.scheme as Scheme) : 'auto'
	};
}

const write = (doc: EditorDoc, fields: Data) => {
	doc.site.value.theme = { ...obj(doc.site.value.theme), ...fields };
};

/**
 * A preset: its id and every value it stores (fonts, radii, surface, density). The colours and the
 * scheme stay as they are; a site without them gets Blento's defaults, which it showed already.
 */
export function setPreset(doc: EditorDoc, id: PresetId): void {
	const theme = obj(doc.site.value.theme);
	// A stored colour is kept as it is (a hex accent too); none gives the default it showed.
	const color = (value: unknown, fallback: string): ThemeColor => {
		const { r, g, b } = obj(value);
		return [r, g, b].every((channel) => typeof channel === 'number')
			? (structuredClone(value) as ThemeColor)
			: toColor(fallback)!;
	};
	const scheme = SCHEMES.includes(theme.scheme as Scheme) ? (theme.scheme as Scheme) : 'auto';
	write(
		doc,
		presetTheme(id, {
			accent: color(theme.accent, 'pink'),
			base: color(theme.base, 'stone'),
			scheme
		}) as unknown as Data
	);
}

export function setColor(doc: EditorDoc, role: 'accent' | 'base', name: string): void {
	const color = paletteName(name) && toColor(name);
	if (!color) return;
	write(doc, { [role]: color });
}

export function setScheme(doc: EditorDoc, scheme: Scheme): void {
	if (!SCHEMES.includes(scheme)) return;
	write(doc, { scheme });
}
