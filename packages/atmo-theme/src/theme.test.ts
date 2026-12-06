import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { palette as migrationSeeds } from '@blento/atmo-page';
import { deltaE, inGamut } from './color.ts';
import {
	AA,
	STEPS,
	accentNames,
	baseNames,
	contrast,
	contrastPairs,
	deriveRamp,
	findFont,
	fonts,
	mergeTheme,
	namedRamp,
	nodeColorVars,
	oklchTo8bit,
	palettes,
	parseOklch,
	presetIds,
	presetTheme,
	presets,
	resolveFont,
	resolveTheme,
	rgbToOklch,
	seedOf,
	themeAttributes,
	themeToCss,
	themeToVars,
	type PaletteName,
	type Rgb
} from './index.ts';

/** The names stored by Blento sites today (snapshot of 1,974 repositories, 2026-11). */
const ACCENTS_IN_USE = [
	...['blue', 'pink', 'sky', 'red', 'violet', 'indigo', 'yellow', 'orange', 'amber', 'teal'],
	...['emerald', 'green', 'fuchsia', 'purple', 'cyan', 'rose', 'lime']
];
const BASES_IN_USE = [
	...['slate', 'stone', 'gray', 'zinc', 'neutral', 'mist', 'mauve', 'taupe', 'olive']
];

const color = (name: string): Rgb & { name: string } => ({ ...migrationSeeds[name], name });

describe('palettes', () => {
	it('every name in use resolves to its exact ramp', () => {
		for (const name of [...ACCENTS_IN_USE, ...BASES_IN_USE]) {
			const role = BASES_IN_USE.includes(name) ? 'base' : 'accent';
			const theme = resolveTheme({ [role]: color(name) });
			expect(theme[role].name, name).toBe(name);
			expect(theme[role].ramp, name).toEqual(palettes[name as PaletteName]);
		}
		expect([...accentNames].sort()).toEqual([...ACCENTS_IN_USE].sort());
		expect([...baseNames].sort()).toEqual([...BASES_IN_USE].sort());
	});

	it('the seeds the migration stores are the 500 steps', () => {
		for (const [name, seed] of Object.entries(migrationSeeds)) {
			expect(seedOf(name as PaletteName), name).toEqual(seed);
		}
	});

	it('the name wins over the rgb value, and an unknown name falls back to the rgb value', () => {
		const named = resolveTheme({ accent: { r: 1, g: 2, b: 3, name: 'teal' } });
		expect(named.accent.ramp).toEqual(palettes.teal);
		const unknown = resolveTheme({ accent: { r: 255, g: 0, b: 0, name: 'crimson' } });
		expect(unknown.accent.name).toBeUndefined();
		expect(unknown.accent.ramp).toEqual(deriveRamp({ r: 255, g: 0, b: 0 }, 'accent'));
	});

	it("Kit's two alias names give the palettes Kit maps them to", () => {
		expect(namedRamp('sand')).toEqual(palettes.taupe);
		expect(namedRamp('sage')).toEqual(palettes.olive);
		expect(namedRamp('constructor')).toBeUndefined();
	});

	it('ramps are stable', () => {
		// Pinned values: a change here changes the look of existing sites.
		expect(palettes.pink[500]).toBe('oklch(65.6% 0.241 354.308)');
		expect(palettes.stone[100]).toBe('oklch(97% 0.001 106.424)');
		expect(palettes.mist[500]).toBe('oklch(56% 0.021 213.5)');
		expect(palettes.taupe[950]).toBe('oklch(14.7% 0.004 49.3)');
		expect(deriveRamp({ r: 255, g: 0, b: 0 }, 'accent')).toMatchInlineSnapshot(`
			{
			  "100": "oklch(94.13% 0.0296 29.23)",
			  "200": "oklch(88.85% 0.0588 29.23)",
			  "300": "oklch(81.22% 0.1065 29.23)",
			  "400": "oklch(71.13% 0.1819 29.23)",
			  "50": "oklch(97.3% 0.0133 29.23)",
			  "500": "oklch(62.8% 0.2577 29.23)",
			  "600": "oklch(54.98% 0.2257 29.23)",
			  "700": "oklch(47.35% 0.1945 29.23)",
			  "800": "oklch(41.01% 0.1685 29.23)",
			  "900": "oklch(36.32% 0.1493 29.23)",
			  "950": "oklch(25.7% 0.1057 29.23)",
			}
		`);
		expect(deriveRamp({ r: 0, g: 0, b: 0 }, 'base')).toMatchInlineSnapshot(`
			{
			  "100": "oklch(96.6% 0 0)",
			  "200": "oklch(92.5% 0 0)",
			  "300": "oklch(87.1% 0 0)",
			  "400": "oklch(71.3% 0 0)",
			  "50": "oklch(98.6% 0 0)",
			  "500": "oklch(55.5% 0 0)",
			  "600": "oklch(44.5% 0 0)",
			  "700": "oklch(37.4% 0 0)",
			  "800": "oklch(27.3% 0 0)",
			  "900": "oklch(21.3% 0 0)",
			  "950": "oklch(14.3% 0 0)",
			}
		`);
		expect(deriveRamp({ r: 255, g: 0, b: 0 }, 'accent')).toEqual(
			deriveRamp({ r: 255, g: 0, b: 0 }, 'accent')
		);
	});
});

describe('derived ramps', () => {
	const seeds: Rgb[] = [];
	for (let r = 0; r <= 255; r += 51) {
		for (let g = 0; g <= 255; g += 51) for (let b = 0; b <= 255; b += 51) seeds.push({ r, g, b });
	}

	it('an accent keeps the seed at 500, its hue, and gets darker step by step', () => {
		for (const seed of seeds) {
			const ramp = deriveRamp(seed, 'accent');
			const source = rgbToOklch(seed);
			const steps = STEPS.map((step) => parseOklch(ramp[step]));
			for (let i = 1; i < steps.length; i++) {
				expect(steps[i].l, JSON.stringify(seed)).toBeLessThan(steps[i - 1].l);
			}
			for (const step of steps) expect(inGamut(step, 2e-3)).toBe(true);
			if (source.l >= 0.585 && source.l <= 0.795) {
				const middle = oklchTo8bit(ramp[500]);
				for (const channel of ['r', 'g', 'b'] as const) {
					expect(Math.abs(middle[channel] - seed[channel])).toBeLessThanOrEqual(1);
				}
			}
			if (source.c > 0.02) {
				for (const step of steps) {
					if (step.c > 0.005) expect(Math.abs(step.h - source.h)).toBeLessThan(0.01);
				}
			}
		}
	});

	it('a base is a tint: the reference lightness for every seed, little chroma', () => {
		const grey = deriveRamp({ r: 0, g: 0, b: 0 }, 'base');
		for (const seed of seeds) {
			const ramp = deriveRamp(seed, 'base');
			for (const step of STEPS) {
				const value = parseOklch(ramp[step]);
				expect(value.l).toBeCloseTo(parseOklch(grey[step]).l, 3);
				expect(value.c).toBeLessThanOrEqual(0.0501);
			}
		}
	});

	it('from a named seed, the derived ramp is close to the named one', () => {
		for (const [names, role, limit] of [
			[accentNames, 'accent', 0.11],
			[baseNames, 'base', 0.03]
		] as const) {
			for (const name of names) {
				const derived = deriveRamp(seedOf(name), role);
				for (const step of STEPS) {
					const distance = deltaE(parseOklch(derived[step]), parseOklch(palettes[name][step]));
					expect(distance, `${name}-${step}`).toBeLessThan(limit);
				}
			}
		}
	});

	it('the one site with hex colours (#ff0000 on #000000) gets a red ramp on greys', () => {
		const theme = resolveTheme({ accent: { r: 255, g: 0, b: 0 }, base: { r: 0, g: 0, b: 0 } });
		expect(oklchTo8bit(theme.accent.ramp[500])).toEqual({ r: 255, g: 0, b: 0 });
		expect(parseOklch(theme.base.ramp[500]).c).toBe(0);
	});
});

describe('resolveTheme', () => {
	it('no theme is classic-1 with pink and stone, as Blento defaults today', () => {
		const theme = resolveTheme();
		expect(theme.preset).toBe('classic-1');
		expect(theme.accent.name).toBe('pink');
		expect(theme.base.name).toBe('stone');
		expect(theme).toEqual(resolveTheme(presetTheme('classic-1')));
	});

	it('what the migration writes for classic-1 resolves to the preset', () => {
		// packages/atmo-page/src/migrate.ts, themeOf().
		const migrated = {
			preset: 'classic-1',
			scheme: 'auto',
			accent: color('sky'),
			base: color('zinc'),
			bodyFont: { generic: 'sans' },
			headingFont: { generic: 'sans' },
			cardRadius: 'xl',
			buttonRadius: 'xl',
			surface: 'flat',
			density: 'normal'
		};
		expect(resolveTheme(migrated)).toEqual(
			resolveTheme(presetTheme('classic-1', { accent: 'sky', base: 'zinc' }))
		);
	});

	it('a page overrides the site per field', () => {
		const site = presetTheme('classic-1', { accent: 'pink', base: 'stone' });
		const page = { accent: color('teal'), cardRadius: 'none' };
		const theme = resolveTheme(site, page);
		expect(theme.accent.name).toBe('teal');
		expect(theme.base.name).toBe('stone');
		expect(theme.cardRadius).toBe('none');
		expect(theme.buttonRadius).toBe('xl');
		expect(theme.preset).toBe('classic-1');
		expect(mergeTheme(site, page)).toEqual({ ...site, ...page });
		// A font is replaced as a whole, not merged with the site's.
		const fonts = resolveTheme(
			{ bodyFont: { family: 'Nunito', generic: 'rounded' } },
			{ bodyFont: { generic: 'mono' } }
		);
		expect(fonts.bodyFont.id).toBe('geist-mono');
		// Missing and null fields keep the site's value.
		expect(resolveTheme(site, { accent: undefined, base: null } as never)).toEqual(
			resolveTheme(site)
		);
		expect(resolveTheme(site, null)).toEqual(resolveTheme(site));
	});

	it('a page can switch the preset; stored site values still apply', () => {
		const site = presetTheme('classic-1');
		const theme = resolveTheme(site, { preset: 'mono-1' });
		expect(theme.preset).toBe('mono-1');
		expect(theme.cardRadius).toBe('xl');
		expect(theme.tokens.light.cardBorder).toBe(presets['mono-1'].look.light.cardBorder);
	});

	it('stored values win over the preset; the preset fills what is missing or unknown', () => {
		const theme = resolveTheme({
			preset: 'mono-1',
			cardRadius: 'lg',
			surface: 'glass',
			density: 7 as never
		});
		expect(theme.cardRadius).toBe('lg');
		expect(theme.buttonRadius).toBe('none');
		expect(theme.surface).toBe('bordered');
		expect(theme.density).toBe('compact');
		expect(theme.bodyFont.id).toBe('geist-mono');
	});

	it('an unknown preset renders the stored values with lexicon defaults', () => {
		const theme = resolveTheme({ preset: 'brutal-9', cardRadius: 'sm' });
		expect(theme.preset).toBeUndefined();
		expect(theme.cardRadius).toBe('sm');
		expect(theme.buttonRadius).toBe('lg');
		expect(theme.surface).toBe('flat');
		expect(theme.density).toBe('normal');
		expect(theme.scheme).toBe('auto');
		expect(theme.tokens.light).toEqual(resolveTheme().tokens.light);
	});

	it('survives anything stored', () => {
		for (const junk of [null, 1, 'x', [], { accent: 'pink' }, { accent: { r: 'a' } }]) {
			expect(() => themeToCss(resolveTheme(junk as never, junk as never))).not.toThrow();
		}
		const theme = resolveTheme({ accent: { r: 999, g: -5, b: 12.6 }, scheme: 'sepia' });
		expect({ r: theme.accent.r, g: theme.accent.g, b: theme.accent.b }).toEqual({
			r: 255,
			g: 0,
			b: 13
		});
		expect(theme.scheme).toBe('auto');
	});

	it('every preset is complete and its stored values resolve to themselves', () => {
		const roles = Object.keys(resolveTheme().tokens.light).sort();
		for (const id of presetIds) {
			const stored = presetTheme(id);
			const theme = resolveTheme(stored);
			expect(theme.preset).toBe(id);
			for (const key of ['cardRadius', 'buttonRadius', 'surface', 'density'] as const) {
				expect(theme[key]).toBe(stored[key]);
			}
			expect(theme.bodyFont.family).toBe(stored.bodyFont.family);
			expect(theme.headingFont.family).toBe(stored.headingFont.family);
			for (const surface of ['flat', 'bordered', 'elevated']) {
				const variant = resolveTheme({ ...stored, surface });
				for (const scheme of ['light', 'dark'] as const) {
					expect(Object.keys(variant.tokens[scheme]).sort()).toEqual(roles);
				}
				expect(() => themeToCss(variant)).not.toThrow();
			}
		}
	});
});

describe('fonts', () => {
	it('a known family resolves; an unknown one degrades to its generic', () => {
		expect(resolveFont({ family: 'Nunito' }).id).toBe('nunito');
		expect(resolveFont({ family: 'geist mono variable' }).id).toBe('geist-mono');
		expect(resolveFont({ family: 'Papyrus', generic: 'serif' }).id).toBe('source-serif-4');
		expect(resolveFont({ family: 'Papyrus', generic: 'cursive' }).id).toBe('geist');
		expect(resolveFont(undefined).id).toBe('geist');
		expect(findFont('Comic Sans')).toBeUndefined();
	});

	it('every stack ends in system fonts of its generic, and every font has a stylesheet', () => {
		const sheets = readdirSync(new URL('../fonts/', import.meta.url));
		for (const font of Object.values(fonts)) {
			const { stack } = resolveFont({ family: font.family });
			expect(stack.startsWith(`'${font.cssFamily}', `)).toBe(true);
			expect(stack).toMatch(/(sans-serif|serif|monospace)$|Emoji'$/);
			expect(sheets).toContain(`${font.id}.css`);
			const css = readFileSync(new URL(`../fonts/${font.id}.css`, import.meta.url), 'utf8');
			expect(css).toContain(`@fontsource-variable/${font.id}/`);
			expect(css).not.toMatch(/https?:/);
		}
	});

	it("classic-1 uses the app's font stacks", () => {
		// apps/web/src/app.css, --blento-font-sans and --blento-font-mono.
		const { shared } = resolveTheme().tokens;
		expect(shared.fontBody).toBe(
			"'Geist Variable', ui-sans-serif, system-ui, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji'"
		);
		expect(shared.fontMono).toBe(
			"'Geist Mono Variable', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
		);
	});
});

describe('themeToCss', () => {
	it('classic-1 holds the values of the app', () => {
		const { shared, light, dark } = themeToVars(resolveTheme());
		expect(shared['--theme-card-radius']).toBe('1.5rem');
		expect(shared['--theme-button-radius']).toBe('1rem');
		expect(shared['--theme-card-margin']).toBe('12px');
		expect(shared['--theme-card-margin-wide']).toBe('16px');
		expect(shared['--accent-500']).toBe(palettes.pink[500]);
		expect(shared['--base-500']).toBe(palettes.stone[500]);
		expect(light['--theme-page-bg']).toBe('var(--base-50)');
		expect(dark['--theme-page-bg']).toBe('var(--base-900)');
		expect(light['--theme-card-bg']).toBe('color-mix(in oklab, var(--base-200) 50%, transparent)');
		expect(dark['--theme-card-bg']).toBe('color-mix(in oklab, var(--base-950) 50%, transparent)');
		expect(light['--theme-card-accent-bg']).toBe('var(--accent-400)');
		expect(dark['--theme-card-accent-bg']).toBe('var(--accent-500)');
		expect(light['--theme-card-shadow']).toBe('0 0 #0000');
	});

	it('auto emits light, then dark for the class and for the browser preference', () => {
		const css = themeToCss(resolveTheme());
		expect(css.match(/--theme-page-bg:/g)).toHaveLength(3);
		expect(css).toContain('@media (prefers-color-scheme: dark)');
		expect(css).toContain(":root:where(.dark, [data-theme='dark'])");
		expect(css).toContain('color-scheme: light;');
		expect(themeToCss(resolveTheme(), { dark: 'class' })).not.toContain('@media');
		expect(themeToCss(resolveTheme(), { dark: 'media' })).not.toContain('.dark');
		expect(themeToCss(resolveTheme(), { selector: '.site' })).toContain('.site [data-theme-scope]');
	});

	it('a fixed scheme emits one set', () => {
		for (const scheme of ['light', 'dark'] as const) {
			const theme = resolveTheme({ scheme });
			const css = themeToCss(theme);
			expect(css.match(/--theme-page-bg:/g)).toHaveLength(1);
			expect(css).toContain(`color-scheme: ${scheme};`);
			expect(css).not.toContain('@media');
			expect(css).toContain(`--theme-page-bg: var(--base-${scheme === 'dark' ? 900 : 50});`);
			expect(themeAttributes(theme).class).toBe(scheme);
		}
		expect(themeAttributes(resolveTheme())).toEqual({
			'data-preset': 'classic-1',
			'data-surface': 'flat',
			'data-density': 'normal'
		});
	});

	it('stored strings never reach the stylesheet', () => {
		const attack = '}</style><script>alert(1)</script>';
		const css = themeToCss(
			resolveTheme({
				preset: attack,
				scheme: attack,
				accent: { r: 1, g: 2, b: 3, name: attack },
				bodyFont: { family: attack, generic: attack },
				cardRadius: attack,
				surface: attack,
				density: attack
			})
		);
		expect(css).not.toContain('script');
		expect(css).not.toContain('<');
		expect(JSON.stringify(themeAttributes(resolveTheme({ preset: attack })))).not.toContain(
			'script'
		);
	});

	it("a node's own colour is an accent ramp", () => {
		expect(nodeColorVars(color('rose'))['--accent-400']).toBe(palettes.rose[400]);
		expect(Object.keys(nodeColorVars({ r: 10, g: 200, b: 90 }))).toHaveLength(11);
	});

	it("a node's colour is taken as stored: garbage gives no variables, never NaN or a throw", () => {
		const garbage = [
			...[null, undefined, 'pink', 7, true, [], {}, { r: 1, g: 2 }],
			...[
				{ r: NaN, g: 0, b: 0 },
				{ r: Infinity, g: 0, b: 0 },
				{ r: '1', g: 2, b: 3 }
			],
			...[{ r: 1, g: 2, b: {} }, { r: 1, g: 2, b: 3n }, { name: 'nope' }, { name: 5 }]
		];
		for (const value of garbage) {
			expect(nodeColorVars(value as never), JSON.stringify(String(value))).toEqual({});
		}
		// Out-of-range and fractional channels are clamped and rounded; a name works on its own.
		expect(nodeColorVars({ r: 1e308, g: -4, b: 0.4 })).toEqual(
			nodeColorVars({ r: 255, g: 0, b: 0 })
		);
		expect(nodeColorVars({ name: 'rose' } as never)).toEqual(nodeColorVars(color('rose')));
		expect(nodeColorVars({ r: NaN, g: 0, b: 0, name: 'rose' })['--accent-500']).toBe(
			palettes.rose[500]
		);
		const attack = { r: 1, g: 2, b: 3, name: '}</style><script>' };
		for (const value of [...garbage, attack, { r: 1e308, g: -4, b: 0.4 }]) {
			const css = JSON.stringify(nodeColorVars(value as never));
			expect(css).not.toMatch(/NaN|undefined|Infinity|script/);
		}
		expect(Object.keys(nodeColorVars(attack))).toHaveLength(11);
	});

	it('on a wrapper, the dark class may sit on <html>', () => {
		const dark = '--theme-page-bg: var(--base-900);';
		const css = themeToCss(resolveTheme(), { selector: '.site', dark: 'class' });
		// On the wrapper itself, and on any ancestor unless the wrapper says light.
		expect(css).toContain(".site:where(.dark, [data-theme='dark']),");
		expect(css).toContain(
			":where(.dark, [data-theme='dark']) .site:not(:where(.light, [data-theme='light'])),"
		);
		expect(css).toContain(
			":where(.dark, [data-theme='dark']) .site:not(:where(.light, [data-theme='light'])) [data-theme-scope] {"
		);
		expect(css.split(dark)).toHaveLength(2);
		expect(css).not.toContain('@media');
		// The default mode: the class rules the same way, and the browser preference only where
		// neither the wrapper nor an ancestor forces a scheme.
		const both = themeToCss(resolveTheme(), { selector: '.site' });
		expect(both).toContain(":where(.dark, [data-theme='dark']) .site:not(");
		expect(both).toContain('\t.site:not(:where(.light, .light *, .dark, .dark *,');
		// The root needs no ancestor rule, and a fixed scheme has no switch at all.
		expect(themeToCss(resolveTheme(), { dark: 'class' })).not.toContain(') :root');
		expect(themeToCss(resolveTheme({ scheme: 'light' }), { selector: '.site' })).not.toContain(
			'.dark'
		);
	});

	it('is the same output for the same input', () => {
		for (const id of presetIds) {
			const stored = presetTheme(id, { accent: 'violet', base: 'mauve' });
			expect(themeToCss(resolveTheme(stored))).toBe(themeToCss(resolveTheme(stored)));
		}
		expect(themeToCss(resolveTheme(presetTheme('playful-1')))).toMatchSnapshot();
	});
});

describe('contrast (WCAG 2 AA, 4.5:1)', () => {
	const NEW = presetIds.filter((id) => id !== 'classic-1');

	it('the contrast function agrees with known values', () => {
		expect(contrast({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21, 5);
		expect(contrast({ r: 118, g: 118, b: 118 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(4.54, 2);
	});

	it.each(NEW)('%s passes for every accent and base name, in both schemes', (id) => {
		let pairs = 0;
		for (const accent of accentNames) {
			for (const base of baseNames) {
				for (const pair of contrastPairs(resolveTheme(presetTheme(id, { accent, base })))) {
					pairs++;
					expect(
						pair.ratio,
						`${accent}/${base} ${pair.scheme}: ${pair.text} on ${pair.on.join(' on ')}`
					).toBeGreaterThanOrEqual(AA);
				}
			}
		}
		expect(pairs).toBe(17 * 9 * 46);
	});

	it.each(NEW)('%s passes for every surface style', (id) => {
		for (const surface of ['flat', 'bordered', 'elevated']) {
			for (const accent of accentNames) {
				for (const base of ['stone', 'slate', 'neutral', 'olive'] as const) {
					const theme = resolveTheme({ ...presetTheme(id, { accent, base }), surface });
					for (const pair of contrastPairs(theme)) {
						expect(
							pair.ratio,
							`${surface} ${accent}/${base} ${pair.scheme}: ${pair.text} on ${pair.on[0]}`
						).toBeGreaterThanOrEqual(AA);
					}
				}
			}
		}
	});

	it.each(NEW)('%s passes for derived ramps from any colour', (id) => {
		const bases: Rgb[] = [
			{ r: 0, g: 0, b: 0 },
			{ r: 255, g: 255, b: 255 },
			{ r: 255, g: 0, b: 0 },
			{ r: 20, g: 40, b: 200 },
			{ r: 240, g: 230, b: 140 }
		];
		for (let r = 0; r <= 255; r += 51) {
			for (let g = 0; g <= 255; g += 51) {
				for (let b = 0; b <= 255; b += 51) {
					for (const base of bases) {
						const theme = resolveTheme({ ...presetTheme(id), accent: { r, g, b }, base });
						for (const pair of contrastPairs(theme)) {
							expect(
								pair.ratio,
								`${r},${g},${b} on ${base.r},${base.g},${base.b} ${pair.scheme}: ${pair.text} on ${pair.on[0]}`
							).toBeGreaterThanOrEqual(AA);
						}
					}
				}
			}
		}
	});

	it('classic-1 keeps the contrast of today’s Blento: the known low pairs and no others', () => {
		// classic-1 reproduces the current look exactly, including where it is below AA. This pins
		// the list so it cannot grow. Lowest ratio per pair over all 153 accent/base combinations.
		const low = new Map<string, number>();
		for (const accent of accentNames) {
			for (const base of baseNames) {
				const theme = resolveTheme(presetTheme('classic-1', { accent, base }));
				for (const pair of contrastPairs(theme)) {
					if (pair.ratio >= AA) continue;
					const key = `${pair.scheme}: ${pair.text} on ${pair.on[0]}`;
					low.set(key, Math.min(low.get(key) ?? 21, pair.ratio));
				}
			}
		}
		expect(Object.fromEntries([...low].sort())).toMatchInlineSnapshot(`
			{
			  "dark: buttonText on buttonBg": 4.28,
			  "dark: cardAccentBody on cardAccentBg": 3.7,
			  "dark: cardAccentHeading on cardAccentBg": 3.92,
			  "dark: cardAccentLink on cardAccentBg": 3.46,
			  "dark: cardAccentText on cardAccentBg": 3.7,
			  "dark: cardAccentTextMuted on cardAccentBg": 3.12,
			  "dark: link on pageBg": 3.7,
			  "light: cardLink on cardBg": 2.56,
			  "light: cardLink on pageBg": 2.81,
			  "light: cardTextMuted on cardBg": 3.78,
			  "light: cardTextMuted on pageBg": 4.11,
			  "light: link on pageBg": 1.83,
			}
		`);
	});

	it('classic-1 main text passes on the page and on base cards for every name', () => {
		const main = ['text', 'textMuted', 'cardText', 'cardHeading', 'cardBody', 'labelText'];
		for (const accent of accentNames) {
			for (const base of baseNames) {
				const theme = resolveTheme(presetTheme('classic-1', { accent, base }));
				for (const pair of contrastPairs(theme)) {
					if (main.includes(pair.text)) expect(pair.ratio).toBeGreaterThanOrEqual(AA);
				}
			}
		}
	});
});

describe('runtime', () => {
	it('the library imports nothing from Node', () => {
		const dir = new URL('./', import.meta.url);
		for (const file of readdirSync(dir)) {
			if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue;
			const source = readFileSync(new URL(file, dir), 'utf8');
			expect(source, file).not.toMatch(/from 'node:|require\(|process\.|document\.|window\./);
		}
	});
});
