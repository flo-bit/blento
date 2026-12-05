# Kit and rich-text security update

## Runtime dependencies

The web app uses published `@atmo-dev/kit` 0.8.0, not the old events-ui package or a
vendored pre-release. A checked-in pnpm patch currently validates `EventLinksList`
and `ExternalRsvpNotice` URLs and adds the shared `@atmo-dev/kit/urls` entry:
published 0.8.0 still rendered those record URLs unchecked and lacks that entry. The matching source fix, SSR tests and release changeset are in
`00-atmo-kit/kit`. Remove the patch and its `patchedDependencies` entry only after
upgrading to a published release containing that fix; do not just drop the patch.

Kit 0.7.1 fixed stored XSS in event descriptions; 0.8.0 adds a
validated Markdown document renderer and replaces the vulnerable recursive rich-text
tokenizer. Event descriptions are parsed in the server loader and passed to
`EventView` as `data.description`. Raw HTML is displayed as text, not executed.

Svelte is updated to 5.57.3 and SvelteKit to 2.70.4. FoxUI still uses DOMPurify
internally, so a workspace override requires DOMPurify 3.4.17 or newer.

Blento's own Markdown/post rendering previously used a regex sanitizer during SSR
and until DOMPurify loaded in the browser. That fallback allowed entity-obfuscated
JavaScript links, forms and other active markup. `src/lib/helpers/sanitize.ts` now
uses js-xss's synchronous HTML allowlist in both environments. It preserves basic
Markdown formatting, links, images, tables and syntax-highlighting classes, but
removes scripts, embedded documents, forms, event handlers and arbitrary CSS.
Sanitize generated HTML last, after Markdown rendering or other interpolation.
Do not add regex-only fallbacks or client-only sanitization.

External record navigation imports `safeHttpUrl` directly from `@atmo-dev/kit/urls`:
only absolute, credential-free HTTP(S) destinations are accepted. Kit owns the only
implementation; its older `safeWebUrl` exports remain aliases for compatibility.
Friends and updated-profile cards fall back to a known profile route for invalid
site URLs. `safeLinkHref` additionally preserves intentional local paths, fragments,
email and telephone actions for configurable card links; executable schemes and
ambiguous protocol-relative/backslash destinations are rejected. This helper is
also imported directly from Kit; Blento has no app-local URL validator.

The authenticated image proxy only serves PNG, JPEG, GIF, WebP, AVIF and BMP.
SVG and unknown MIME types are rejected, and redirects are not followed. Successful
responses use `nosniff`, a sandboxed restrictive CSP, attachment disposition and
`private, no-store`. Fetching the response for image uploads still works, but direct
navigation downloads instead of opening a same-origin document. Redirecting image
URLs now need to be replaced with a direct raster-image URL. This closes the
redirect bypass; the existing hostname filter is not a DNS-resolution/rebinding
security guarantee. On deployment, purge any existing CDN/proxy cache entries for
`/api/image-proxy`: responses previously cached with a public one-day lifetime do
not acquire the new headers retroactively. Previously cached browser responses can
also remain until their old lifetime expires.

## Integration details

- Vite excludes Kit's entries from dependency optimization because its map imports
  a worker asset. Explicitly include `@internationalized/date` so Kit and optimized
  bits-ui share the same `Time` class; resolving the same package version alone is
  not enough.
- Map cards emit the MapLibre worker with `?worker&url` rather than relying on a
  relative URL beside the bundled map module.
- Kit's semantic colours follow Blento's explicit light/dark theme, including the
  initial light HTML when JavaScript is disabled.
- bits-ui, internationalized/date and tiptap versions are aligned across Kit,
  FoxUI and the app. Only Kit 0.8.0 bypasses the package release-age policy.

## Verification

From `apps/web`, run `pnpm check`, `pnpm test`, `pnpm lint` and `pnpm build`.
From the repository root, `pnpm install --frozen-lockfile` verifies the lockfile.
`sanitize.test.ts` covers both raw post HTML and generated Markdown;
`events/richtext.test.ts` exercises the installed Kit parser and SSR renderer.
`image-proxy.test.ts` covers MIME types, redirect refusal, authentication and response
headers; `urls.test.ts`, `FriendsCard.test.ts` and `events/navigation.test.ts` cover
record URL validation and the installed Kit patch, including initial SSR markup.
Browser checks should cover initial HTML with JavaScript disabled, light/dark theme
toggling, a map card, and the event editor's date/time controls. Test writes only
against fixtures or an explicitly authorized test account.

## Remaining audit findings

This update fixes the known event-description and app sanitizer XSS paths; it is
not a complete dependency security audit or a SvelteKit 3 migration. On 2026-11-08,
`pnpm audit --prod` still reported 31 high, 55 moderate and 13 low findings across
other dependency paths. Examples include old Satori through sveltekit-og, Hono
through Contrail, and toolchain/HTTP/media dependencies. SvelteKit's remaining
low-severity prerender-cache-header advisory requires 3.x. Do not interpret a
passing build or these regression tests as an audit-clean dependency tree.

The Svelte dev inspector also emits a `document is not defined` error from its own
injected UI in a map worker during development; map tiles render, and this does
not occur in the production Worker. Keep this separate from worker asset loading
failures and test the production map as well.
