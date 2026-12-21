# Builder counts

Only the `atmo-page` Wrangler environment binds `PRODUCT_EVENTS` to `atmo_page_product`.
Workers Analytics Engine creates the dataset on first write. Verify the binding and account
limits before launch. To stop recording, remove that binding. Do not change `ANALYTICS` or
`ANALYTICS_DATASET`: those serve website owners. The stored page version changes because old
HTML included Umami; allow for cache refills and re-rendering.

Each point has just `blob1` (a fixed event name) and Analytics Engine's automatic timestamp
and sampling weight. No index or journey key. The browser sends a bodyless, credentialless
same-origin POST to `/api/product-event`, with one predefined `X-Atmo-Event` header. The
endpoint accepts at most one point per request without restoring sessions. Browser counters
are untrusted, including publish signals. Requests can be forged, blocked or lost. Monitor
volume and apply edge limits if needed. These are approximate actions, not unique visitors,
linked conversions or proof of a successful external share.

- `home`: homepage mounted, not the editor's embedded template picker.
- `start_template`, `start_blank`: starter saved or applied, including confirmed replacements.
  `start_blento`: explicitly chose and opened a Blento copy. Not draft restoration.
- `first_edit`: first dirty, undoable document change observed after initial restoration per
  editor opening, excluding starter import, draft reapplication and save transitions.
- `publish_intent`: guest publish action or owner publish button, not retries or modal confirmation.
- `sign_in_start`: builder/login sign-in or signup attempt. `sign_in_complete`: server OAuth
  callback establishing the signed-in hint. Already hinted sessions are not counted again.
- `first_publish`: successful first save that wrote the site record. `update`: successful
  subsequent write or deletion, including overwrite. Pending newer edits do not undo a confirmed
  write. Failed, partial and no-op saves do not count.
- `share_copy`, `share_native`: editor link copy or native share promise resolved. No visitor
  share tools, QR downloads or destination tracking.

Daily totals and starter mix in the Analytics Engine SQL API (today is incomplete):

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day,
  blob1 AS event, SUM(_sample_interval) AS actions
FROM atmo_page_product
WHERE timestamp >= NOW() - INTERVAL '14' DAY
GROUP BY day, event ORDER BY day DESC, event
```

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day,
  SUM(IF(blob1 = 'start_template', _sample_interval, 0)) AS templates,
  SUM(IF(blob1 = 'start_blank', _sample_interval, 0)) AS blanks,
  SUM(IF(blob1 = 'start_blento', _sample_interval, 0)) AS blento
FROM atmo_page_product
WHERE timestamp >= NOW() - INTERVAL '14' DAY
GROUP BY day ORDER BY day DESC
```
