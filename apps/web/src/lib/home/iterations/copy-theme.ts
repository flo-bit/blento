/**
 * The homepage's palette roles and Wobbly for a local copy in the editor. Worked out from the
 * draft's theme each time, also one being tried in Design: nothing of the first choice is kept.
 * The rules are the preview's own stylesheets, pointed at the editor's page.
 */
import { mergeTheme, rampVars, resolveTheme, type ThemeInput } from '@atmo-dev/kit/page-theme';
import { EDITOR_SCOPE } from '#lib/atmo/theme.ts';
import type { ThemeView } from '#lib/page/types.ts';
import {
	applyChoice,
	readChoice,
	type Choice,
	type Mode
} from '#lib/page-editor/design/catalog.ts';
import compactRules from './compact-links.css?raw';
import carouselRules from './preview-carousel.css?raw';
import essayRules from './preview-essay.css?raw';
import feedRules from './preview-feed.css?raw';
import magazineRules from './preview-magazine.css?raw';
import mosaicRules from './preview-mosaic.css?raw';
import musicRules from './preview-music.css?raw';
import stripRules from './preview-strip.css?raw';
import './preview-touch.css';
import webspaceRules from './preview-webspace.css?raw';
import { paletteCss } from './preview-palette.ts';
import paletteRules from './preview-palette.css?raw';
import type { LayoutId } from './SwitcherLayouts.ts';
import { homeDesigns, pillCss, wobbly } from './wobbly.ts';
import wobblyRules from './wobbly.css?raw';

/** The editor draws the same parts, some in a frame of its own while they are edited. */
export const pointAtEditor = (css: string) =>
	css
		.replace(/\[data-atmo-site=(['"])home-preview\1\]/g, EDITOR_SCOPE)
		.replace(/\[data-flip-id=(['"])([\w-]+)\1\]/g, ":is([data-flip-id='$2'], [data-node='$2'])")
		.replace(/#(preview-[\w-]+)/g, ":is(#$1, [data-section='$1'])")
		.replace(/\.identity\b/g, '[data-profile]')
		.replace(/\ba\.row-card\b/g, '.row-card')
		// A row's text is a field, one box further in.
		.replace(/& > span:first-of-type/g, '$&, & > .flex-1 > :first-child')
		.replace(/& > span(?= \{)/g, '$&, & > .flex-1')
		.replace(/:is\(\.grid-card, \.place\)/g, ':is(.grid-card, .place, [data-node] > :where(div))')
		.replace(
			/(\.tile(?::nth-child\([^)]*\))?) > \.card(?![\w-])/g,
			'$1 :is(.tile > .card, [data-node] .card)'
		)
		.replace(/ > \.picture\b/g, ' :is(.tile > .picture, [data-node] .picture)')
		// Four pills take turns. While edited, each is alone in its row and the rows are counted.
		.replace(/&(:nth-child\(4n[^)]*\))/g, '&$1, [data-row]$1 &');
const rules = pointAtEditor(
	[
		paletteRules,
		wobblyRules,
		compactRules,
		musicRules,
		magazineRules,
		essayRules,
		feedRules,
		webspaceRules,
		carouselRules,
		mosaicRules,
		stripRules
	].join('\n')
);

const frame = `
${EDITOR_SCOPE} [data-profile] .profile-name { width: fit-content; max-width: 100%; }
/* Without an upload the editor makes a picture up. The button to add one stays. Blento has a profile. */
${EDITOR_SCOPE}:not([data-layout-preview='grid']) {
	& div.profile-avatar[aria-hidden='true'] { display: none; }
	& button:has(> div.profile-avatar[aria-hidden='true']) > span { position: static; }
}
`;

/** The stored theme as a homepage choice. The editor's own reader does not know Wobbly. */
export function copyChoice(theme: unknown, dark: boolean): Choice {
	const choice = readChoice(theme, dark);
	const name = (theme as { designName?: unknown } | undefined)?.designName;
	return { ...choice, design: homeDesigns.find((d) => d.name === name) ?? choice.design };
}

export function copyTheme(
	view: ThemeView,
	layout: LayoutId,
	site: unknown,
	page?: unknown
): ThemeView {
	const theme = mergeTheme(site as ThemeInput, page as ThemeInput);
	const choice = copyChoice(theme, false);
	const { scheme } = resolveTheme(theme);
	// One line per mode. A page that is always light or dark takes its own on any device.
	const modes = (css: string) =>
		scheme === 'auto'
			? css
			: css
					.split('\n')
					.filter((line) => line.startsWith('.dark ') === (scheme === 'dark'))
					.map((line) => line.replace(/^\.dark /, ''))
					.join('\n');
	const ramps = (mode: Mode, selector: string) => {
		const { accent, base } = resolveTheme(
			applyChoice(theme, choice, { ...choice, scheme: mode }) as ThemeInput
		);
		const vars = { ...rampVars(accent.ramp, 'accent'), ...rampVars(base.ramp, 'base') };
		return `${selector} {${Object.entries(vars)
			.map(([name, value]) => `${name}: ${value};`)
			.join('')}}`;
	};
	return {
		...view,
		css: [
			view.css,
			// A stored theme has one pair of ramps, from the mode it was chosen in.
			modes(`${ramps('light', EDITOR_SCOPE)}\n${ramps('dark', `.dark ${EDITOR_SCOPE}`)}`),
			modes(paletteCss(choice, EDITOR_SCOPE)),
			choice.design === wobbly ? modes(pillCss(choice, EDITOR_SCOPE)) : '',
			rules,
			frame
		].join('\n'),
		attributes: {
			...view.attributes,
			'data-home-theme': choice.design.name,
			'data-layout-preview': layout
		}
	};
}
