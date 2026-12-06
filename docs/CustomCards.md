# Custom Cards

see `src/lib/cards` for how cards are made.

Notes:

- Cards should be styled to work in light and dark mode (with dark: class modifier) as well as when cards are colorful (= bg-color-400/500 for the card) (with accent: modifier).
- Please test newly created cards:
  - in light/dark mode
  - with and without colored cards
  - in edit mode and not in edit mode
  - on mobile and desktop (note that there's two different mobile "modes", one dependent on screen size and one enabled when pointer: coarse)
- A card with `groups` shows up in the add-card dialog with its `name`. For a small drawing instead of the icon, add the type to `previews` in `src/lib/components/card-command/catalog.ts` (the drawings are static: no card code runs and nothing is fetched when the dialog opens).
- Settings live in the card settings panel: build them from `src/lib/cards/_settings` (`SettingsField`, `SettingsToggle`, `SettingsSegmented`, …) so they look like the others.
