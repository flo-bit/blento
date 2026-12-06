# @blento/atmo-theme

Stored `page.atmo.theme` values in, CSS variables out. Pure functions, no framework, no Node or DOM
API: runs in Node, Workers and the browser.

```ts
import { resolveTheme, themeToCss, themeAttributes } from '@blento/atmo-theme';
import '@blento/atmo-theme/fonts.css'; // once, in the app's global CSS or layout

const theme = resolveTheme(site.theme, page.theme); // page overrides the site per field
const css = themeToCss(theme); // `:root { --accent-50: …; --theme-card-radius: …; }` + dark
const attributes = themeAttributes(theme); // { class?: 'dark', 'data-preset': 'classic-1', … }
```

Put `css` in a `<style>` in the head and the attributes on `<html>`. The stylesheet contains only
values from fixed tables and numbers, never a stored string, so it is safe to inline.

## What the stylesheet sets

- `--accent-50 … --accent-950`, `--base-50 … --base-950`: the two ramps, under the names Kit's
  theme uses. Tailwind utilities such as `bg-base-200` and Kit's components keep working, and
  the palette classes on `<html>` (`pink`, `stone`) are no longer needed.
- `--theme-*`: one variable per role. Colours (`--theme-page-bg`, `--theme-text`,
  `--theme-card-bg`, `--theme-card-text`, `--theme-card-accent-bg`, `--theme-button-bg`, …) have a
  light and a dark value. The rest is the same in both: `--theme-font-body`,
  `--theme-font-heading`, `--theme-card-radius`, `--theme-button-radius`, `--theme-card-margin`,
  `--theme-card-padding`, `--theme-card-border-width`, `--theme-card-shadow`, …. The full list is
  `ColorTokens` and `SharedTokens` in `src/presets.ts`.
- `color-scheme`.

Scheme `light` or `dark` emits one set. `auto` emits both; `themeToCss(theme, { dark })` says what
switches: `'both'` (default: the browser preference unless `<html>` has `.light`/`.dark` or
`data-theme`, the same rule as Kit's `dark:` variant), `'class'` (Blento today: mode-watcher sets
`.dark`), or `'media'`. With a `selector` other than `:root`, the class may sit on an ancestor such
as `<html>`; a class on the element itself wins.

A card with its own colour (`node.style.color`) gets its own accent ramp:
`style={nodeColorVars(color)}` plus the `data-theme-scope` attribute. The colour roles are set
again on that element, so `--theme-card-accent-bg` follows the card's ramp. `nodeColorVars` takes
the stored value as it is and returns `{}` for anything that is not a colour.

## Resolution

Renderer default → site theme → page theme, per field (`mergeTheme`). Then:

- A stored value wins over the preset's value for that field. The preset fills fields that are
  missing or hold an unknown value.
- The preset supplies what the vocabulary cannot express: which step of the ramps each role uses
  in light and dark, shadows, weights.
- An unknown preset id renders the stored values with the lexicon defaults and the generic look.
- No theme at all is `classic-1` with `pink` and `stone`.

`presetTheme(id, { accent, base })` is the complete stored theme an editor writes when the user
picks a preset.

## Presets

| id          | fonts                          | radii  | surface    | density    | look                                                             |
| ----------- | ------------------------------ | ------ | ---------- | ---------- | ---------------------------------------------------------------- |
| `classic-1` | Geist                          | `xl`   | `flat`     | `normal`   | today's Blento, unchanged                                        |
| `minimal-1` | Source Serif 4 headings, Geist | `sm`   | `flat`     | `spacious` | white page, no card backgrounds, pale accent cards, dark buttons |
| `playful-1` | Nunito                         | `full` | `elevated` | `normal`   | accent-tinted page and cards on a solid offset shadow            |
| `mono-1`    | Geist Mono                     | `none` | `bordered` | `compact`  | square, hairline borders in the text colour                      |

Each preset also defines the other two surface styles, so the user may change `surface` alone.

## Colours

A stored colour is `{ r, g, b, name? }`.

- **Known name** (the 26 Tailwind 4.3 palettes; `sand` and `sage` are Kit's aliases for `taupe` and
  `olive`): the exact Tailwind ramp. The name wins over the RGB value. `src/palettes.ts` is
  generated from `tailwindcss/theme.css` (`pnpm palettes`), which is where Blento's colours come
  from today.
- **No name, or an unknown one**: a ramp derived from the RGB value in OKLCH (`deriveRamp`).
  - Accent: the seed is step 500 and its hue is kept on every step. Its lightness is used as is
    when inside the range of the named palettes at 500 (0.585 to 0.795), else moved to the nearest
    edge. Lighter steps go towards white and darker ones towards black in the proportions of the
    average named ramp, each kept inside the lightness range the named palettes span at that step
    (step 700 at most 0.515). Chroma is the seed's times the average chroma curve. A step outside
    sRGB is brought in by lowering chroma only.
  - Base: a tint. Lightness is the average neutral curve whatever the seed; the seed gives the hue
    and at most 0.05 chroma. Black, white and grey give pure greys, close to `neutral`.
  - Because derived steps stay inside the lightness ranges of the named ones, the contrast a preset
    has on named palettes holds for derived ones (tested for 216 accents on 5 bases).

**Dark** is not a second ramp. Both schemes use the same two ramps; the preset says which step
each role takes in each scheme (classic-1: page `base-50` in light and `base-900` in dark, card
`base-200` at 50% and `base-950` at 50%, accent card `accent-400` and `accent-500`, …).

`contrastPairs(theme)` returns the WCAG contrast of every text role on its surface, for an editor
that wants to warn about a colour choice.

## Fonts

A fixed set, self-hosted, no font CDN. Each font is an npm package of woff2 files
(`@fontsource-variable/*`, dependencies of this package); the stylesheets in `fonts/` import their
`@font-face` rules and the app's bundler ships the files with the app's own assets.

| stored `family`  | generic   | stylesheet                                    |
| ---------------- | --------- | --------------------------------------------- |
| `Geist`          | `sans`    | `@blento/atmo-theme/fonts/geist.css`          |
| `Source Serif 4` | `serif`   | `@blento/atmo-theme/fonts/source-serif-4.css` |
| `Geist Mono`     | `mono`    | `@blento/atmo-theme/fonts/geist-mono.css`     |
| `Nunito`         | `rounded` | `@blento/atmo-theme/fonts/nunito.css`         |

`@blento/atmo-theme/fonts.css` imports all four. That is the simple choice: the rules carry
`unicode-range` and `font-display: swap`, so a browser downloads a file only when text on the page
uses that font and script.

Fallback: a family outside the set resolves to the font of its `generic`; an unknown generic is
`sans`. Every `font-family` value ends with the system fonts of the generic, which is also what
shows while a file loads or when it is missing.

## classic-1 against today's app

`compare/` renders real sites with today's app and with these variables, and compares computed
values in a browser. It does not touch `apps/web` or any network: the app is built and run under
`wrangler dev` with a config that has no bindings, and reads go to a local stand-in for the PLC
directory, PDS, profile query and image CDN (`compare/network.ts`), which serves the public
records of the local snapshot. Pictures are generated placeholders.

```sh
(cd apps/web && PUBLIC_DOMAIN=http://127.0.0.1:5631 pnpm exec vite build)
(cd apps/web && pnpm exec wrangler dev --local -c ../../packages/atmo-theme/compare/wrangler.jsonc \
  --port 5631 --ip 127.0.0.1 --persist-to /tmp/blento-theme-compare-state)
pnpm --filter @blento/atmo-theme compare          # exits 1 when a value differs
pnpm --filter @blento/atmo-theme screenshots      # the presets on the same content
```

`demo/` is the small renderer both scripts use (the common card kinds, with Blento's layout
numbers). It is a harness, not the app's renderer.

## Tests

`pnpm --filter @blento/atmo-theme test`: every palette name resolves to its exact ramp, pinned
ramp values, derived ramps (monotone, in gamut, seed at 500), per-field page overrides, unknown and
hostile stored values, fonts, the emitted CSS, and WCAG AA (4.5:1) for all text on its surface in
both schemes for `minimal-1`, `playful-1` and `mono-1` with every accent and base name, every
surface style, and derived ramps. `classic-1` reproduces today's look including the places where
today's look is below AA; those pairs are pinned in the test so the list cannot grow.
