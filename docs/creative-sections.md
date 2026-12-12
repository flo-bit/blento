# Creative sections in the v3 editor

Try `/edit/try` with v3 enabled. Start with **Templates → Portfolio** to edit a Split, Gallery and Timeline on the same page. For a single gallery, start with **Photography**. No example text or images are inserted. A guest draft lives in this browser; signing in, importing into an empty site and publishing are separate actions.

## Editing

- **Structure → Sections** switches between Simple (one content section per page) and Advanced. A profile is separate. Grid, List, Gallery, Carousel, Hero and Collage share the same layout switcher. A conversion that would lose content is unavailable. Use Advanced to add a different layout without replacing the current one.
- **Add → Sections** searches layouts. The **+** in a section header adds content to that section. The separate **+** below it inserts another section. Click the section name for styling or use its grip or arrow keys to reorder. The section menu controls width, spacing, background, visibility, duplication and moving to another page. Names in the outline are not headings. Hidden sections are still stored in public records.
- Click a heading, caption, button label, neighbor name or other authored text to edit it in place. Change the URL separately. On Collage and Zine, type directly on the sheet and drag text with its move handle. The layer toolbar has a reserved row; layer details open over the page, not below the canvas.
- Double-click the current page in the navigation (or press F2) to rename it. Enter or blur saves the label; Escape cancels. Returning from Preview restores the editing scroll position.
- Choose **Crop image** on the photo itself: Grid and List photos, link previews and backgrounds, Split, Hero, all five Gallery layouts, Carousel, Marquee, neighbor pictures and the page profile. In Collage and Zine, select a photo and use the crop icon in the layer toolbar. Drag to pan, pinch or use the slider over the image, then click the same button (now a checkmark) or press Escape. Reset restores the original framing. Aspect ratios stay in the image menu where the layout allows them. Framing never edits the source file, fullscreen original or site icon.
- **Site settings → Fonts & corners** changes the heading and body fonts independently. The fonts are Kit’s self-hosted set. Choosing a preset reapplies its fonts and shape settings.
- **Site settings → Share this page’s layout** copies a link to a blank design. Separately, the owner can opt into a “Use this layout” link on the published page. Switching this off and publishing removes that link but cannot revoke a previously copied design.

## Live lists

In a List, choose **Add a card → Live list** to mix live entries with your own rows. In Advanced, **Add → Sections → Live list** creates a standalone feed. Combine up to eight sources: your Bluesky posts, upcoming events, all your blog posts, individual publications, or RSS. Pick a publication from your account or paste its `at://did:…/site.standard.publication/…` address. A guest can configure sources but does not request live data.

Each source has a limit of 1–20. Entries are sorted together by date (events by start time), newest first, deduplicated and capped at the total limit (up to 50). Five posts plus five events can yield ten entries, not just two. An unavailable source does not suppress the others. Resolution uses bounded windows, the normal page source budget and the tools API for RSS. The first source remains a native Kit list fallback; `style.feed` describes the composition. Existing lists keep their original binding until edited.

## Record boundaries

Sections are Kit flow containers with a `preset` and ordinary children. `style.block` holds family-specific presentation data. `style.section` holds the outline name and common appearance. Both are untrusted; validate every field when reading. Keep record numbers integral. Do not store CSS, HTML, original image data or object URLs in display options. Use local slots or piece keys, not child IDs, for layout associations: duplicating or moving a section can change every node ID.

`apps/web/src/lib/page/blocks.ts` registers families and card eligibility. `page-blocks/<family>/View.svelte` is the published entry point. The separate editor registry discovers `Editor.svelte` and optional `Settings.svelte`. Never import the editor from a published view. Use `EditorState.replaceBlock` for compound edits, including all retained and new subtree tasks. `setBlock` merges options and `undefined` removes a key. Start new content only on an explicit action, not in mount hooks or effects.

`page/layout-link.ts` rebuilds a small versioned recipe from an allowlist on export **and** import. The URL fragment is not a document, an invitation to collaborate or a secret. The recipe contains visible section types, approved styling, and empty text or heading slots for card layouts. It does not contain artwork, profile details, links, writing or source IDs. Canvas pieces and live sources are not cloned. Links are limited to 8,000 encoded characters, 24 sections and 40 card slots per section. The invitation flag is per page (`theme.shareLayout`) and is not inherited. Accepting a link adds a new page if the guest already has a site, preserving that site’s theme. No message is sent.

## Stickers

**Add → Sticker** works in Simple and Advanced. Drag from the picker directly onto the page, or tap a sticker to place it. On touch, start sideways to lift; vertical swipes scroll the picker. Move it with the pointer or arrow keys (Shift for larger steps). Rotate above the center, resize at the bottom right, or tap either handle for one step. Pin the center to the card or section beneath it, or send the sticker behind the content. Recover covered stickers from **Add → Sticker → On this page**. Switch to Phone to adjust the mobile placement separately. Preview and published artwork let clicks through.

These are top-level image or AT link leaves with `preset: 'page-sticker'`, not sections. `style.sticker` holds integer poses for `wide` and `default`: x in thousandths of the page width, y in pixels, size, angle, layer and optional target-relative pin. If the target disappears, the page coordinates are the fallback. An unset device follows the other device. Neither decoration positions nor artwork are part of layout gifts. Sticker sheets and the stickers inside Collage and Zine remain local to their sections.

All four entry points use Kit’s picker. Signed-out visitors can search Explore, use 20 starter cutouts or upload images. Starters become local PNG files, not AT records. Created and Saved are available to the signed-in owner. To connect a local Atmo Stickers catalog on port 5328, start Vite with `VITE_LOCAL_STICKERS=true`. Development does not fall through to production. On atmo.page, `/api/stickers` reads anonymous Explore from `https://stickers.atmo.pink`; if unavailable, starters and uploads still work.

Until Kit ships the export, the app uses a vendored MIT copy. To exercise upstream, point `ATMO_KIT_PATH` at a Kit checkout built with `dist/stickers.js` and restart Vite. This uses only the picker entry, not a local replacement for the editor engine.

```sh
ATMO_KIT_PATH=/path/to/built/kit pnpm --filter @blento/web exec vitest run src/lib/page-blocks/stickers/records.test.ts
```

A selection stores an ordinary AT link plus the original record and rendition CIDs. The browser checks the current public record before displaying artwork. Changed, removed or unsupported originals do not silently become another sticker. There is no implicit copy, OAuth inside the picker or app-owned bulk index. Remove the vendored copy, optional alias and type shim when the minimum Kit version exports the picker.

## Before launch

Run [the browser and renderer checks](Testing.md). Also exercise a disposable authenticated account against a real test PDS: import, reload, duplicate and move a pending upload, publish, check the page records, images and cached public HTML, then remove the invitation and republish. Confirm `style.block`, `style.section`, `style.sticker`, `style.imageFrame` and `theme.shareLayout` survive. Verify a saved sticker from another test account, including changes and removal. Neither a guest test nor a fake repository proves PDS/CDN behavior.

The guestbook uses an existing Bluesky post and public replies. No new submission service or private guestbook is implied. [Private pages](private-pages.md) require a separate access-controlled data and media path.
