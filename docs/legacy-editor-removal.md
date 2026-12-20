# Editing and rendering atmo.page

Paths are relative to `apps/web/src/lib`. See [CustomCards](CustomCards.md) for registration and the theme, sizing, network and testing checklist.

## One editor, two public read formats

- `page-editor/PageEditor.svelte` edits a Kit `PageDocument`. Use `page-editor/registry.ts` for creation, `canvas/` for interactions and `page-blocks/` for specialist layouts. Both block editors and canvas components have dynamic imports. The guest editor, homepage starters and `/dev/cards` are not alternate publication pipelines.
- `atmo/view.server.ts` prefers `page.atmo.site/self`. Without it, public views (including custom domains) still read the old page, card, section, node and home publication records through `@blento/legacy-migrate`. This path never writes. Keep indexing those inputs. The old blog routes still serve `site.standard.document` posts.
- `page/cards/views.ts` owns native card views. `atmo/view/Body.svelte` dispatches cards, lists and specialist bodies. `page/cards/loads.ts` and `atmo/cards.server.ts` own their source reads. For Live use `page/feed.ts`, `page/resolve-feed.ts` and `page-editor/ui/FeedSettings.svelte`. Bluesky-only carousels use fitted posts and the post reader; mixed feeds keep their generic presentation.
- `cards/` still supplies settings, creation dialogs, upload helpers, sizing and unmigrated views. Do not remove a definition because it has no renderer there. For example, Margin and Statusphere still have browser fallbacks, and Derakkuma, Last.fm and Semble have specialist loaders. Keep `atmo/profile.server.ts` for profile reads and those remaining loaders.

## First edit with Blento

`page-editor/load.server.ts` reads the owner’s PDS strictly. A native site wins. Otherwise only actual cards or graph leaves qualify. `BlentoChoice.svelte` checks the owner’s local draft before offering reuse. Reuse calls `import.remote.ts` with the expected DID; the server checks the session and native site again. Start fresh goes through the normal blank-site and explicit guest handoff UI. Neither choice publishes.

`page-editor/drafts.ts` stores the immutable starting document in IndexedDB alongside Kit’s DID-scoped replay index. The first committed choice wins. A pre-cutover draft targeting the deterministic Blento home needs that base reconstructed once. Guest drafts are in a different database. A choice is local to this browser and origin until publication. Other devices cannot see unpublished choices. A failed read or local reservation is not an empty site.

`migrateForDraft` keeps usable link conversions and omits unsupported, private or incomplete cards from the copy only. An empty or unsafe copy stops reuse. The owner sees the omitted count and any partial-copy warning on each open and must acknowledge it before publishing. The review stays with the local starting document, not in site records. External assets still go through Kit’s publish tasks, which can report simplifications.

Publish writes native pages first and the site record last. On failure keep the draft, retry or review the conflict. Do not delete the site record to roll back a release: doing that can expose the public Blento fallback again. `PUBLIC_ATMO_WRITE` and `PUBLIC_ATMO_WRITE_DIDS` control publishing, not editor selection. Generic repo commands no longer accept Blento page mutations. Old unsaved editor tabs must finish before cutover. The separately confirmed **Delete website** action still explicitly includes original Blento records and the home publication to prevent fallback resurrection. It is not a draft reset.

## Checks

See [Testing](Testing.md). `load.server.test.ts` exercises strict reads, unsupported records and duplicate registration. `e2e/review-blento.spec.ts` uses fictional local owners, `e2e/drafts.spec.ts` tests IndexedDB races, and the Snowglobe suites exercise disposable PDS publication. Stored HTML changes require a render version bump and inspection of `pnpm test:update`.
