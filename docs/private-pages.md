# Private pages: proposed experiment, not a feature flag

An unlisted `page.atmo.page` is still public. Neither a hidden menu entry, a secret path, nor an authenticated front end makes a public repo record private. Don't publish the page and then try to restrict the URL.

## Smallest useful version

A creator makes a new page for a handful of named readers, e.g. a family photo zine. The creator edits; members can only read. A copied link identifies the page but grants no access. Signed-out readers see a generic sign-in screen; a nonmember sees no title, image, account-specific hint or membership list. Start with **one native memberspace per page** under the creator's authority, both public flags off, no public roster, no readers until deliberately added. This is permissioned data, not end-to-end encryption. The PDS can read it and revocation cannot recall copies.

Keep the document editing surface, not the public publication pipeline:

- Define a distinct space type and record collection for a self-contained snapshot of sections, theme, title and locally owned media references. Restrict reads to the authority's writer repo, not arbitrary records by members. A separate host adapter owns all persistence and a separate private page switcher lists owned spaces. No entry, title, thumbnail, navigation link or pointer in public site records. No sharing via the guest editor, layout templates, or public export.
- Obtain explicit OAuth consent for that type, collections, operations and media. Use the existing server OAuth client and released Spaces helpers. First prototype direct owner calls and exact-Space, viewer-authorized reads, not a shared index. Evaluate `@atmo-dev/groups/space`'s verified reader with a native memberspace and test access after revocation. Do not treat possession of an application sync credential as reader access. If private discovery across many spaces becomes a requirement, evaluate `@atmo-dev/contrail-spaces` separately, including its access lease and plaintext projection tradeoffs.
- Serve on a separate authenticated origin/path **before** public site lookup. No stored-page cache, render queue, CDN, OG previews, analytics, public search, sitemaps, public record references or automatic external embeds. Private, no-store responses; no third-party referrers. Use the same authorization gate on every document and image request, verify the referenced blob against the precise space, owner, record and CID. No public image helper fallback. Do not reuse public assets and call them private. Start with text and local photos, no third-party content fetches.
- Don't reuse public IndexedDB draft keys or retain reader copies by default. Clear ephemeral state on account change. On unavailable hosts, unsupported PDSes, expired authority or failed checks, stop and preserve local edits, never retry via public APIs. Copying an existing public page into a space cannot retract the public version; treat any future private-to-public copy as a distinct explicit publication with a new identity.

## Groups, later

For an existing collective (club, jam, team), the group host can enforce the current reader roles through an `org.atgrp.policy` space. Use the host policy, not a copied roster that drifts after a member leaves. A group-owned publication also needs explicit editor roles, writer identity, attribution and a lifecycle if the author leaves. This is a different product from inviting three friends to a personal page; don't require creating a group for the latter.

## Local go/no-go test

Use a disposable Spaces-capable network with two released PDSes, separate browsers and real test consent; the existing Blento public-write fixtures alone don't establish Spaces support. Create a page and unique image, verify owner-only, add a read-only member on PDS B, check an outsider cannot see either resource, check revocation (including an existing browser session and media URL), host outage, sign-out, account switching, and deletion/recreation. Inspect the public repo, public HTML/OG, caches, anonymous blob routes, export and logs for absence of private data. Repeat in workerd. For Groups, repeat with an actual supported group host, role removal and a closed group. No production schema, account, or membership changes are part of this experiment.
