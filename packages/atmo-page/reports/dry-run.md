# Migration dry run

Mapping `src/migrate.ts` over every repository in the 8 Nov 2026 snapshot. Nothing was written to a PDS.

|                                                            |       |
| ---------------------------------------------------------- | ----: |
| Repositories scanned                                       |  1974 |
| Legacy Blento records read (cards, sections, nodes, pages) | 14294 |
| Repositories converted (any legacy record)                 |  1786 |
| Pages written                                              |  1803 |
| Nodes written                                              | 16385 |
| Records failing validation                                 |     0 |
| Unmapped card types                                        |     0 |
| Repositories whose second run differed                     |     0 |

## Page size

- Largest page: 179.6 kB with 673 nodes (bracket.isageek.net).
- Most nodes: 673 in 179.6 kB (bracket.isageek.net).
- Median page 2.4 kB, 99th percentile 31.9 kB.
- Pages over 50 kB: 10; over 100 kB: 3; over 150 kB: 1; over 1 MB: 0.
- The reference PDS accepts 1,000,000 bytes of JSON per `putRecord`. Budget in this package: 500 kB and 1000 nodes per page; pages over it: 0.

## Left for the write step

- `uploadImage`: 697
- `resolveHandle`: 115
- `reuploadBlob`: 52

## Not carried over exactly

- 37 × button without a link; kept as text with the button presentation
- 26 × retired card type; kept as a link card
- 25 × no usable link kept as text
- 4 × cards on a page without a page record
- 3 × plain-text password of an unfinished secret image not copied
- 2 × GIF card without a Giphy URL dropped
- 1 × `hideOnMobile` has no equivalent; the card shows in both arrangements
- 1 × image card without an image; dropped

## Content written

| Content                                        | Nodes |
| ---------------------------------------------- | ----: |
| `page.atmo.content#link`                       |  4468 |
| `page.atmo.content#text`                       |  2924 |
| `(container: page.atmo.layout#grid)`           |  1836 |
| `page.atmo.content#profile`                    |  1661 |
| `page.atmo.content#image`                      |  1591 |
| `page.atmo.content#embed`                      |   656 |
| `(container: page.atmo.layout#flow)`           |   305 |
| `app.blento.content.latestPost`                |   267 |
| `app.blento.content.blueskyFeed`               |   220 |
| `app.blento.content.githubProfile`             |   199 |
| `page.atmo.content#location`                   |   197 |
| `app.blento.content.blueskyMedia`              |   166 |
| `app.blento.content.statusphere`               |   145 |
| `app.blento.content.dinoGame`                  |   145 |
| `page.atmo.content#recordRef`                  |   140 |
| `app.blento.content.atprotoCollections`        |   137 |
| `app.blento.content.clock`                     |   132 |
| `app.blento.content.tetris`                    |   129 |
| `app.blento.content.popfeedReviews`            |   116 |
| `app.blento.content.rpgActor`                  |    80 |
| `app.blento.content.drawing`                   |    71 |
| `app.blento.content.friends`                   |    71 |
| `app.blento.content.lastfmRecentTracks`        |    63 |
| `app.blento.content.guestbook`                 |    60 |
| `app.blento.content.tealfmPlays`               |    55 |
| `app.blento.content.countdown`                 |    51 |
| `app.blento.content.vcard`                     |    47 |
| `app.blento.content.sembleCollection`          |    39 |
| `app.blento.content.germDM`                    |    37 |
| `app.blento.content.upcomingEvents`            |    36 |
| `app.blento.content.secretImage`               |    34 |
| `app.blento.content.margin`                    |    32 |
| `app.blento.content.latestLivestream`          |    32 |
| `app.blento.content.rockskyPlays`              |    32 |
| `app.blento.content.rssFeed`                   |    31 |
| `app.blento.content.bufoStatus`                |    24 |
| `app.blento.content.lastfmProfile`             |    20 |
| `app.blento.content.lastfmTopAlbums`           |    20 |
| `app.blento.content.video`                     |    20 |
| `app.blento.content.upcomingRsvps`             |    19 |
| `app.blento.content.lastfmTopTracks`           |    19 |
| `app.blento.content.npmxLikes`                 |    18 |
| `app.blento.content.rawImage`                  |    10 |
| `app.blento.content.listenbrainzNowPlaying`    |     8 |
| `app.blento.content.listenbrainzRecentListens` |     7 |
| `app.blento.content.githubContributors`        |     7 |
| `app.blento.content.roomyChat`                 |     6 |
| `app.blento.content.hero`                      |     2 |

## The 10 trickiest repositories

| Repository                 | Legacy records                           | Result                                                      | Notes                                                                                                                                           |
| -------------------------- | ---------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| japan.selfhosted.social    | 113 cards, 28 sections, 0 nodes, 0 pages | 1 page(s), 29 sections, 142 nodes, largest 79.5 kB, 0 to do | –                                                                                                                                               |
| blento.app                 | 83 cards, 2 sections, 0 nodes, 3 pages   | 5 page(s), 9 sections, 92 nodes, largest 16.6 kB, 3 to do   | retired card type; kept as a link card; button without a link; kept as text with the button presentation; cards on a page without a page record |
| bracket.isageek.net        | 671 cards, 0 sections, 0 nodes, 0 pages  | 1 page(s), 2 sections, 673 nodes, largest 179.6 kB, 0 to do | –                                                                                                                                               |
| jyc.dev                    | 54 cards, 0 sections, 0 nodes, 3 pages   | 4 page(s), 6 sections, 60 nodes, largest 9.2 kB, 2 to do    | –                                                                                                                                               |
| davidterterian.bsky.social | 72 cards, 0 sections, 0 nodes, 2 pages   | 3 page(s), 5 sections, 77 nodes, largest 17.3 kB, 2 to do   | button without a link; kept as text with the button presentation                                                                                |
| flo-bit.dev                | 22 cards, 4 sections, 0 nodes, 2 pages   | 3 page(s), 6 sections, 28 nodes, largest 6.1 kB, 0 to do    | cards on a page without a page record                                                                                                           |
| polijn.org                 | 8 cards, 2 sections, 0 nodes, 1 pages    | 3 page(s), 4 sections, 12 nodes, largest 1.6 kB, 0 to do    | cards on a page without a page record                                                                                                           |
| testdrive2.haiku.garden    | 0 cards, 0 sections, 7 nodes, 1 pages    | 1 page(s), 2 sections, 8 nodes, largest 3.2 kB, 0 to do     | retired card type; kept as a link card                                                                                                          |
| kerka.abnormal.zip         | 8 cards, 1 sections, 0 nodes, 0 pages    | 1 page(s), 2 sections, 10 nodes, largest 116.9 kB, 1 to do  | –                                                                                                                                               |
| testdrive1.haiku.garden    | 0 cards, 0 sections, 6 nodes, 1 pages    | 1 page(s), 2 sections, 7 nodes, largest 2.5 kB, 0 to do     | retired card type; kept as a link card                                                                                                          |
