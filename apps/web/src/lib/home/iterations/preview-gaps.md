# Homepage preview: what is real, what is missing

All thirteen layouts are homepages for atmo.page. Each shows `copy.name` and `copy.what` once,
through either the profile or editable text in the opening sections. `siteOf` in `preview-content.ts`
provides the same site identity for local copies. The published renderer draws the sections from
editor nodes (`pageSections` → `Section` → the block's or card's own view). Photos come from
`preview-media.ts`. The page frame, scoped styles, controls and legal menu belong to the preview.

## Layouts

Thirteen layouts, in the order of the fan:

| Layout                | Sections                                                     | Opens with              |
| --------------------- | ------------------------------------------------------------ | ----------------------- |
| `grid` (Blento)       | Cards: button, map, clock, drawing, photo, text, GitHub icon | side profile            |
| `music`               | Cards, Links (tracks), Text (notes), Text (credits), Links   | playable record sleeve  |
| `links`               | Links: four rows                                             | centered name           |
| `magazine`            | Cards (cover), Links (headings and text columns)             | a magazine cover        |
| `gallery`             | Gallery: four photos, justified, edge to edge                | centered name           |
| `webspace`            | Cards, Quote, Website buttons                                | a pixel cat in a window |
| `carousel` (Projects) | Portfolio index and three project pages with a shared header | linked prints           |
| `essay` (Photo essay) | Hero, Gallery, Split                                         | one full-screen photo   |
| `canvas`              | Cards, shown as an endless board                             | its cards               |
| `mosaic` (Studio)     | Cards (photo spread), Card (photo), Text (credit)            | type and photos         |
| `strip` (Journal)     | Cards (masthead), Split, Text, Split, Text (credits)         | name beside intro       |
| `blog`                | Text, Divider, List of the owner's blog posts                | the name                |
| `feed`                | Text, List of Bluesky posts from the page owner              | name beside a stream    |

Replacing the name and introduction requires only content edits, not changes to the layout.
Blento, Links and Gallery use a profile and one section; Canvas is one Cards section marked as a
board. Local copies opt into content-first editing: Simple lets you replace content even across
multiple sections, and Advanced exposes structural controls. This does not change ordinary editor
sessions. `simpleSections` still has the one-section
Carousel, Hero and Collage the editor knows. `?layout=hero` opens Journal and `?layout=collage`
opens Blento; older copies still open. A project may use its cover again on its own page.

The dock opens a local copy for every layout. On `/home-preview` the optional in-page trial links
activate the same action, using the committed layout, style and colors. Their stored URLs must use
HTTPS, so on HTTP the native anchors still point to `https://atmo.page/edit/try`; the hydrated
preview handles activation locally. Other links keep their destinations. Changing layout leaves
the chosen style and colors alone.

Privacy, Terms and Imprint are atmo.page's own. `SiteFooter.svelte` shows them in the margin outside
the layouts, so no copy inherits them.

Projects has an index and three case studies. The sampler uses `?layout=carousel` for the index
and `&project=toucan`, `&project=shoal` or `&project=beetle` for an individual print. The editor
gets all four pages in one draft, with native page navigation. In Simple, use the header to move
between pages. In visitor Preview, the covers also open their project pages. Older single-page
Projects drafts are not migrated.

The dated notes in Journal come from this repository's commits.

For local review, `previewLight` temporarily pins `/home-preview` and its copies to light mode.
It does not change saved preferences or ordinary editor sessions. `preview-motion.ts` animates
visitor entrances and reveals sections once as they enter the viewport. Changing style or colors
alone does not replay them. Editing and the Canvas camera are excluded, and switching on reduced
motion cancels active entrances.

## Missing editor support

- **A profile without a picture.** The published `Profile` always draws the picture or a person
  icon. The preview hides that link with one CSS rule in `Preview.svelte`. Needed: a "no picture"
  choice in the profile, before this page can be published as it looks here.
- **Clock captions.** A card label covers part of the analog and stacked clock faces.
  The labelled clocks on Blento and Canvas use the digital face.
- **Large type.** A text card stops at 6rem and a Hero title at 7.25rem, and both keep an inset that
  Split and Gallery do not have. Larger, edge-aligned mastheads rely on scoped styles.
- **Photo credits.** A photo has a label on top of it but no caption below with a link, so Studio
  names its photographers in the text beside the pictures.
- **Empty cells.** Moving a card pulls the others up into free cells. Studio only leaves cells empty
  where nothing lies below them. Needed for freer spreads: a spacer, or a grid that stays put.
- **Carousel** takes no Map or Drawing cards.
- **Carousel photos** open in the image viewer rather than linking to a separate page.
- **Links in a text row without a card** use the accent color, too light on some palettes. On
  a card they use the ink color.

- **Music playback.** The cover is an image and the tracks are ordinary links. Change a track’s
  title and direct HTTPS audio URL in Simple. `preview-player.ts` connects those rows to the cover
  only on the sampler and in visitor Preview, not while editing or on published sites. The three
  bundled tracks play locally; the draft stores their URLs, not the audio files.
- **Blog posts without an account.** Blog is the editor's own Posts list with its post page, so it
  reads the owner's posts once it is theirs. Here `preview-blog.ts` stands in for the server with
  three local articles. They are never stored in a page or draft, and only fill the list the layout
  starts with: another source, publication or an added one shows the editor's own notice. Their text
  cannot be edited in the copy; the page editor has no editor for posts. The list draws no pictures.
  The copy opens a post over the editor (`?post=`), because the editor cannot open a post page.
- **Feed without a live connection.** Feed uses Kit’s Bluesky posts list for the page owner,
  excluding replies. The homepage and visitor Preview show three sample posts by @flo-bit.dev
  from `packages/sources/test/recordings/feedPages.json`, without avatars or embeds. The butterfly
  opens each original post. `preview-feed.ts` supplies these only for the original owner query,
  up to both limits. They never enter a draft. Simple and Advanced show the native feed controls;
  another author, source, mix or an older RSS copy gets the guest notice instead of sample posts.
  The sample label, stream borders and sticky introduction are local preview styles.
- **Larger titles in a list** are the preview's own (`preview-blog.css`). A published list has one size.

- **Layout rules in a copy.** Music, Magazine, Webspace, Photo essay, Projects, Studio and Journal
  each have a scoped `preview-<id>.css` for details that sections cannot store, such as a masthead's
  type, window frames and photo labels. `copy-theme.ts` maps these selectors to the local editor's
  section and node IDs. ID-specific rules do not follow a duplicated section, and publishing would
  lose the preview styles.
- **Webspace's windows while editing.** A section being edited is drawn without its window, and the
  buttons at their own small size. The editor's Preview shows the page as it is here.

## Left out on purpose

- **Latest post, Popfeed reviews, teal.fm plays and other account cards.** Each needs a real
  account's records. The pages name them in text instead. Needed: an official atmo.page account, or
  approved records.
- **GitHub contributors.** Its source answered `GitHub: status 403` on 2026-12-15. The plain GitHub
  icon card is used.
- **WebTiles.** They would run another author's code on the homepage. Needed: an approved tile.

## Limits of cards in use

- **Photos** are local files. Publishing this page means uploading them as blobs.
- **Drawing** is shown from its pending upload, as in the editor before a save.
- **Clocks** appear after hydration.
- **Map** contacts OpenFreeMap when Blento opens. The map needs WebGL; without it the card is empty.
