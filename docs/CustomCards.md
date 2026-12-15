# Custom Cards

For current cards, see `apps/web/src/lib/page/cards`. The editor lives in `apps/web/src/lib/page-editor`.

## Expanding visual cards

Expand the content itself. A map should feel like a larger map, not a map card inside a second white box.

- For maps, photos, video, music and cinematic film reviews, let the artwork or player fill the dialog edge to edge. Use one outer radius, no inset frame and no duplicate title bar. Full bleed means the edges of the dialog, not necessarily the whole screen.
- Keep important content visible. Anchor a map crop to its pin. For vinyl, let the blurred backdrop fill the dialog and keep the whole sleeve visible. Keep controls, attribution and the close button readable over any artwork.
- Keep the accessible dialog title, keyboard dismissal, focus return and page scroll position. Preserve the current photo, track and playback position. On phones, fit the main controls within the visible viewport. Scroll a long track list or article rather than clipping content.
- Use a regular padded dialog for text-first readers, settings and forms. Reuse Kit's dialog behavior in both cases.

## Legacy card notes (`src/lib/cards`)

- Cards should be styled to work in light and dark mode (with dark: class modifier) as well as when cards are colorful (= bg-color-400/500 for the card) (with accent: modifier).
- Please test newly created cards:
  - in light/dark mode
  - with and without colored cards
  - in edit mode and not in edit mode
  - on mobile and desktop (note that there's two different mobile "modes", one dependent on screen size and one enabled when pointer: coarse)
- A card with `groups` shows up in the add-card dialog with its `name`. For a small drawing instead of the icon, add the type to `previews` in `src/lib/components/card-command/catalog.ts` (the drawings are static: no card code runs and nothing is fetched when the dialog opens).
- Settings live in the card settings panel: build them from `src/lib/cards/_settings` (`SettingsField`, `SettingsToggle`, `SettingsSegmented`, …) so they look like the others.
