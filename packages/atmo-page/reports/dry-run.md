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
- Median page 2.5 kB, 99th percentile 22.0 kB.
- Pages over 50 kB: 3; over 100 kB: 1; over 150 kB: 1; over 1 MB: 0.
- The reference PDS accepts 1,000,000 bytes of JSON per `putRecord`. Budget in this package: 500 kB and 1000 nodes per page; pages over it: 0.

## Left for the write step

- `uploadImage`: 789
- `resolveHandle`: 154
- `uploadDrawing`: 71
- `reuploadBlob`: 52
- `copyVideo`: 48
- `reuploadIcon`: 3

## Not carried over exactly

- 63 × removed card type lastfmRecentTracks; kept as a link card
- 37 × button without a link; kept as text with the button presentation
- 34 × secret image dropped (decision 55)
- 26 × retired card type; kept as a link card
- 26 × no usable link kept as text
- 21 × RSS card without a feed URL dropped
- 20 × removed card type lastfmProfile; kept as a link card
- 20 × removed card type lastfmTopAlbums; kept as a link card
- 19 × removed card type lastfmTopTracks; kept as a link card
- 7 × friends card without accounts; dropped
- 6 × removed card type roomy-chat; kept as a link card
- 4 × cards on a page without a page record
- 2 × hero section dropped (decision 56); its cards kept in a grid
- 2 × GIF card without a Giphy URL dropped
- 1 × `hideOnMobile` has no equivalent; the card shows in both arrangements
- 1 × more than 25 friends; only the first 25 kept (getProfiles limit)
- 1 × image card without an image; dropped

## Dropped (decisions 55–56)

Hero sections (their cards stay, in a grid of their own) and secret images (the image must not
become visible). Card records keep their record key as node id.

- hero section: flo-bit.dev, `at://did:plc:257wekqxg4hyapkq6k47igmp/app.blento.section/3mjng6agh7cct`
- hero section: blento.app, `at://did:plc:4fdwezqvlw4mu2qwn7wqsmej/app.blento.section/3mjqzwwmir2hw`
- secret image: emmakrausberg.eurosky.social, `at://did:plc:2mbicyoe7bckq5rutzedgnks/app.blento.card/3mtqs3uhs72gy`
- secret image: grim.eurosky.social, `at://did:plc:34g3f3yh4hctqbu5sv3x7raf/app.blento.card/3mjvha43bhk36`
- secret image: cstef.dev, `at://did:plc:3yfjht6tsol26mee5ahiceqn/app.blento.card/3mvi4qo5nv2g5`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mj6kmzyyqcot`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mj6kzaisx2af`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mj6mmlp6ostc`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mj6moi22rklr`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjb5xrfdckos`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjb5zkzkwku2`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjb646c5jstn`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjb67a3cdsio`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjc7laxxx2q3`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjcaces3acqi`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjcbnjciqkg4`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjcbpulwck3d`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjcbrdcsakf4`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjcbsvfmbsxp`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjtlmdtkzkrz`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjtlx7k4tcng`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjvgco4i4sp5`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjwcb4kqvcqt`
- secret image: japan.selfhosted.social, `at://did:plc:4fujedm756z5akpjavmv5xek/app.blento.card/3mjwci5d64kco`
- secret image: joelwerner.me, `at://did:plc:5xt44kvdlgd4efdjgeaetgpd/app.blento.card/3msb6i3jmec54`
- secret image: endoxidev.selfhosted.social, `at://did:plc:7yzk7sttrbxaiq2crdtczp7v/app.blento.card/3mstmgym6fc7c`
- secret image: hts.eurosky.social, `at://did:plc:aabdwmy2idrplvpkpqml7sto/app.blento.card/3mmceegtkhk2o`
- secret image: matteopellizzari.eurosky.social, `at://did:plc:azg6j2oyjanqdblvkjqj7b4b/app.blento.card/3mqozpz4tfci2`
- secret image: jjvv00.bsky.social, `at://did:plc:ex4wjx7iidckjygp3asor57r/app.blento.card/3mj4flg5j3c5s`
- secret image: tidalwavexl.bsky.social, `at://did:plc:jyo6pib3dqq7qn5a6yhztxbx/app.blento.card/3morrrvydqk6w`
- secret image: rainsonder.bsky.social, `at://did:plc:k4spxx32k6bj4l7hjfek4fax/app.blento.card/3mzfvqmgmkk6y`
- secret image: turventur.com, `at://did:plc:pklyrvhvpwqynuuhwraqcalv/app.blento.card/3ms5zbqye6snl`
- secret image: calibanscreations.at.app.wafrn.net, `at://did:plc:vk2iaaczouoc33qaxwfcav6v/app.blento.card/3ml6w7zlvxkav`
- secret image: lea.loutre.space, `at://did:plc:wyzra6qiocq57qhfpc2bcfya/app.blento.card/3mpxlatzn7c6v`
- secret image: goddesstex.com, `at://did:plc:xpzzujtczeexcaqhp5ryp5xj/app.blento.card/3mpxnmdyhikg2`
- secret image: spookalucca.tv, `at://did:plc:zi2k3ep3yzo34xjcwxcrkkzg/app.blento.card/3mk24hpmy4kqw`

## Content written

| Content                              | Nodes |
| ------------------------------------ | ----: |
| `page.atmo.content#link`             |  4833 |
| `page.atmo.content#text`             |  3061 |
| `(container: page.atmo.layout#grid)` |  1838 |
| `page.atmo.content#profile`          |  1661 |
| `page.atmo.content#image`            |  1660 |
| `(container: page.atmo.layout#flow)` |  1339 |
| `page.atmo.content#embed`            |   654 |
| `page.atmo.content#recordRef`        |   322 |
| `page.atmo.content#tile`             |   274 |
| `page.atmo.content#view`             |   207 |
| `page.atmo.content#location`         |   196 |
| `page.atmo.card#collections`         |   137 |
| `page.atmo.card#clock`               |   132 |
| `page.atmo.card#countdown`           |    51 |
| `page.atmo.card#video`               |    20 |

## The 10 trickiest repositories

| Repository                 | Legacy records                           | Result                                                      | Notes                                                                                                                                                                                                         |
| -------------------------- | ---------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| japan.selfhosted.social    | 113 cards, 28 sections, 0 nodes, 0 pages | 1 page(s), 29 sections, 123 nodes, largest 48.0 kB, 4 to do | secret image dropped (decision 55)                                                                                                                                                                            |
| blento.app                 | 83 cards, 2 sections, 0 nodes, 3 pages   | 5 page(s), 9 sections, 92 nodes, largest 17.2 kB, 5 to do   | hero section dropped (decision 56); its cards kept in a grid; retired card type; kept as a link card; button without a link; kept as text with the button presentation; cards on a page without a page record |
| flo-bit.dev                | 22 cards, 4 sections, 0 nodes, 2 pages   | 3 page(s), 6 sections, 31 nodes, largest 7.6 kB, 0 to do    | hero section dropped (decision 56); its cards kept in a grid; cards on a page without a page record                                                                                                           |
| bracket.isageek.net        | 671 cards, 0 sections, 0 nodes, 0 pages  | 1 page(s), 2 sections, 673 nodes, largest 179.6 kB, 0 to do | –                                                                                                                                                                                                             |
| jyc.dev                    | 54 cards, 0 sections, 0 nodes, 3 pages   | 4 page(s), 6 sections, 60 nodes, largest 9.4 kB, 3 to do    | –                                                                                                                                                                                                             |
| davidterterian.bsky.social | 72 cards, 0 sections, 0 nodes, 2 pages   | 3 page(s), 5 sections, 77 nodes, largest 17.7 kB, 2 to do   | button without a link; kept as text with the button presentation                                                                                                                                              |
| polijn.org                 | 8 cards, 2 sections, 0 nodes, 1 pages    | 3 page(s), 4 sections, 12 nodes, largest 1.9 kB, 0 to do    | cards on a page without a page record                                                                                                                                                                         |
| testdrive2.haiku.garden    | 0 cards, 0 sections, 7 nodes, 1 pages    | 1 page(s), 2 sections, 8 nodes, largest 3.3 kB, 0 to do     | retired card type; kept as a link card                                                                                                                                                                        |
| testdrive1.haiku.garden    | 0 cards, 0 sections, 6 nodes, 1 pages    | 1 page(s), 2 sections, 7 nodes, largest 2.6 kB, 0 to do     | retired card type; kept as a link card                                                                                                                                                                        |
| openguitar.haiku.garden    | 0 cards, 0 sections, 7 nodes, 1 pages    | 1 page(s), 2 sections, 8 nodes, largest 3.3 kB, 0 to do     | retired card type; kept as a link card                                                                                                                                                                        |
