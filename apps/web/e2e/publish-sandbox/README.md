# Offline publishing playground

After `pnpm install --frozen-lockfile`, run this from the repository root:

```sh
pnpm dev:playground
```

Open [Gallery](http://127.0.0.1:5675/?layout=gallery), [Bento](http://127.0.0.1:5675/?layout=grid), [Carousel](http://127.0.0.1:5675/?layout=carousel) or [Links](http://127.0.0.1:5675/?layout=links&theme=Swiss&colors=Marble). The query selects a starter, not a publishing mode. The playground follows the system light/dark setting.

This builds a standalone fixture and serves it on IPv4 loopback only. Stop with Ctrl+C and restart after source changes. If the port is busy the command fails. Use `pnpm dev:playground --port 5796` for a separate, unused port. Use the same origin and browser profile to reopen existing playground drafts. Use a fresh private window for a clean test. Only use test data.

## Try publishing

1. Click **Start editing** and change the name or picture in Site settings.
2. Choose **Publish**, then **Continue as @mina.example**. The fictional sign-in returns to the real draft review. Go back to editing or publish from Preview.
3. Optionally claim a simulated `.atmo.example` address or choose a site icon or link preview. **Publish** saves locally. **View website** and **Copy link** use the [local result](http://127.0.0.1:5675/p/mina.example). A claim adds an `/as-…` suffix for this session. Try downloading the QR code and story PNG. External sharing is blocked.
4. Return to the [owner editor](http://127.0.0.1:5675/mina.example/edit), edit and **Publish changes**. Reload the result to see the update. **Reset** asks before removing this playground’s drafts, account, address and local site.

## Boundaries

This command is separate from the app and its routes. It builds with `PUBLIC_ATMO_WRITE=0`, rejects conflicting write settings and does not load app env files or OAuth. The server serves static GETs only, with no API, proxy or service worker. The browser blocks external links and requests. The real editor uses Kit’s save pipeline with `FakeRepo` and namespaced browser storage. The published view uses the homepage’s offline renderer. Only the dedicated, network-disabled link preview worker can compile the bundled Takumi WASM. Custom domains, deletion, analytics, account imports, live feeds, maps and other network-backed features are unavailable or use sample content.

## Public account simulator (separate, opt-in)

`pnpm dev:simulate` serves [Simulation](http://127.0.0.1:5676/) in a separate build. Use a fresh browser profile and an unused, dedicated port (`--port 5796` to override). This is not a login. Only use public test data. Do not put credentials in the simulator.

1. Enter an Atmosphere handle, `did:plc` or domain-based `did:web` and press **Load**. Only this action and **Reload public data** request a public snapshot. Choose **Open website** (including its pages), **Import Blento** (with the editor’s omission review) or **Start blank** with the public profile.
2. Edit, undo, preview and publish as usual. **View site** shows the local publication, not unpublished edits. The normal editor’s publishing wording and automatic feed settings describe simulated behavior here. No public page changes.
3. Click **Simulation · Local only** to switch accounts. Open editors stay mounted in this tab, including unsaved edits. Reopen a recent account to restore its browser draft. **Reload public data** looks up the DID, not a possibly reassigned handle. Choosing a replacement requires confirmation. **Reset local changes** returns to the saved snapshot. **Forget** removes that DID’s snapshot, drafts and local publication. Use one tab per simulator; reset and forget invalidate that account across tabs. Close the tab to release in-memory editors.

The IPv4 loopback server accepts an explicit same-origin snapshot request, not arbitrary URLs. The reader resolves handles by DNS TXT and HTTPS, reads the PLC or web DID document and queries the account’s public PDS, including independent hosts. A Bluesky profile and posts are optional. Reads use anonymous HTTPS GETs on port 443 with public IPv4 DNS names only. No redirects, private addresses, external link images, live embeds, analytics, account actions or real writes. Per snapshot: 25 seconds, 16 MiB, up to 50 website pages, 100 records per legacy collection, 20 posts and 24 raster images. Incomplete site/import collections are unavailable rather than treated as empty. Missing blobs can prevent a local save. Collection hints indicate public records, not that every integration works offline. Posts, photos, articles and events are samples from the snapshot, not continuously updated. The published view uses the playground renderer, not server-side enrichment.

To refresh an older account without replacing its drafts or simulated publication, choose **Reload public data**, then **Update reading data** and reload the tab after edits have saved. This updates only the account’s publications, article documents, Popfeed reviews, Margin entries and Semble records, up to 100 per collection. It keeps existing images and the original Blento import source. Partial snapshots can omit older articles or linked cards. Other accounts’ pasted Semble links can be added but cannot load here. **Resume local** alone does not update the snapshot. Do not use reset or replacement to refresh reading data.

To try personalized templates, choose **Start blank**, then **Templates**. The picker uses that account’s snapshot, including up to ten plays each from teal.fm and Rocksky. Missing cards keep their local examples. The editor flags example content for review. Switching requires confirmation and is only available on a single unpublished page, not an opened website or imported Blento.

Offline verification: `node --test apps/web/e2e/publish-sandbox/simulation/reader-check.mjs`, then with the simulator running `node apps/web/e2e/publish-sandbox/simulation/check.mjs` (same optional `--port`). These use synthetic responders and fresh Chromium contexts, not public accounts.

## Browser checks

With the server running and Playwright Chromium installed, run from the repository root. Append the same `--port` to each command if you overrode it.

```sh
node apps/web/e2e/publish-sandbox/check.mjs
node apps/web/e2e/publish-sandbox/story-check.mjs
```

The scripts use fresh desktop and phone contexts, reject unexpected traffic and print temporary directories for screenshots and downloads. They cover sign-in, draft conflicts, retry, publishing, updates, sharing and system appearance. The story check saves first-publish JPEGs and Story PNGs for Bento, Gallery, Carousel, players and fallback layouts. It seeds variants only in the test browser, including a real Carousel made from the Paper Zoo starter’s three Split sections. It checks that private edits stay out of published exports. To repeat selected cases, prefix the story command with their comma-separated screenshot indices, for example `ONLY=18,20,22`.
