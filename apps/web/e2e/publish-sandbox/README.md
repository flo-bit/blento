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

## Browser checks

With the server running and Playwright Chromium installed, run from the repository root. Append the same `--port` to each command if you overrode it.

```sh
node apps/web/e2e/publish-sandbox/check.mjs
node apps/web/e2e/publish-sandbox/story-check.mjs
```

The scripts use fresh desktop and phone contexts, reject unexpected traffic and print temporary directories for screenshots and downloads. They cover sign-in, draft conflicts, retry, publishing, updates, sharing and system appearance. The story check saves first-publish JPEGs and Story PNGs for Bento, Gallery, Carousel, players and fallback layouts. It seeds variants only in the test browser, including a real Carousel made from the Paper Zoo starter’s three Split sections. It checks that private edits stay out of published exports. To repeat selected cases, prefix the story command with their comma-separated screenshot indices, for example `ONLY=18,20,22`.
