# Homepage preview photography

The six photos in `apps/web/static/home/preview/` are from the free [Unsplash License](https://unsplash.com/license) collection. Five are also credited in [the gallery notes](homepage-art.md). Each preview uses the photograph itself, not a crop of a gallery screenshot.

| Local file          | Photographer and source page                                   | Source image                                                                     | Export (px) |
| ------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------- |
| `coast.webp`        | [Vincent Yap](https://unsplash.com/photos/b1jLR9n2er4)         | [Black sand beach](https://images.unsplash.com/photo-1788145653251-234b14e9275a) | 1800 × 1200 |
| `architecture.webp` | [Palina Kharlanovich](https://unsplash.com/photos/AjKly-ZTuEY) | [Concrete stairs](https://images.unsplash.com/photo-1774762720340-8067294bb494)  | 1200 × 1800 |
| `fruit.webp`        | [Mockup Graphics](https://unsplash.com/photos/haSJEJYzl5A)     | [Pear](https://images.unsplash.com/photo-1615484477778-ca3b77940c25)             | 1350 × 1800 |
| `city.webp`         | [Ramon Buçard](https://unsplash.com/photos/7n6CBYnoU9s)        | [Osaka at dusk](https://images.unsplash.com/photo-1782937256380-d68811c476a8)    | 1500 × 1000 |
| `portrait.webp`     | [Maria Lupan](https://unsplash.com/photos/o6X-jtbu_M8)         | [White calla lily](https://images.unsplash.com/photo-1778409556359-971cf7969312) | 1201 × 1800 |
| `detail.webp`       | [REGINE THOLEN](https://unsplash.com/photos/OSKCUpGVXv4)       | [Water in motion](https://images.unsplash.com/photo-1572402230263-20def0e0a6c4)  | 1800 × 1192 |

The photos were resized proportionally and encoded as lossy WebP without cropping or retouching. The preview serves local copies only. The license covers the photographs, not separate rights to people or signage pictured in the street scene. No endorsement is implied.

`covers/` holds the same six photos at 420 px as JPEG, cropped by the small Layout cards.

## Bento map

`osaka.webp` is a single MapLibre still of Shinsekai, Osaka. Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), © [OpenMapTiles](https://openmaptiles.org/), served by [OpenFreeMap](https://openfreemap.org/), with [Natural Earth](https://www.naturalearthdata.com/) relief. The app’s Watercolor style derives from [OSM Liberty](../apps/web/static/licenses/osm-liberty.md) and [Mapbox Open Styles](../apps/web/static/licenses/mapbox-open-styles.md). Keep the credits on the card and in exported images. This is a rendered image, not a tile archive. Respect the [service terms](https://openfreemap.org/tos/): do not crawl, build a batch process or download tiles for offline use.

To refresh manually, use a WebGL browser on the local Vite app. Call `capture({ lat: '34.6525', lon: '135.5063', zoom: 12, watercolor: true }, AbortSignal.timeout(30000))` from `/src/lib/page-editor/map-capture.ts` once and save the returned Blob as `capture.webp`. This uses the editor’s 576 × 448 viewport at 2.5×, with pigment and no settlement labels, pin, caption or credits baked in. Run `magick capture.webp -resize 1152x896 -quality 84 osaka.webp`. Inspect before replacing the file. Update the exact `blobCid` in `og/starter-images.json` and `page/cards/atlas/snapshot.ts` and check its versioned camera key. Tiles and GPU rendering can change over time.

## Profile picture

`mina.webp` (640 × 640) is a crop of bust 16 from Pablo Stanley’s [Open Peeps](https://www.openpeeps.com/) (CC0), on a yellow background. Mina Mori is a fictional cyclist in the Bento starter.
