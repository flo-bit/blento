# Photo essay preview: photography

The Essay layout in the homepage preview (`apps/web/src/lib/home/iterations/preview-essay.ts`) shows six photographs from the free [Unsplash License](https://unsplash.com/license) collection. They are the six credited under Salt air in [the gallery notes](homepage-art.md). The four files below were added for this layout, from the original photographs and not from a screenshot.

| Local file      | Photographer and source page                               | Source image                                                                                | Export (px) | Bytes   |
| --------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------- | ------- |
| `headland.webp` | [Jean Carlo Emer](https://unsplash.com/photos/RBGuooUPgeQ) | [Rocky beach with sea stacks](https://images.unsplash.com/photo-1780833563329-85b54baf1f91) | 1600 × 1061 | 190,426 |
| `shallows.webp` | [Gunnar Kramer](https://unsplash.com/photos/rL0GM9gJWII)   | [Rocky shore](https://images.unsplash.com/photo-1761644233261-aed36d7e1412)                 | 1600 × 1066 | 80,246  |
| `dunes.webp`    | [Anton Sharov](https://unsplash.com/photos/_kkx1WekVRY)    | [Walkway to the sea](https://images.unsplash.com/photo-1473221326025-9183b464bb7e)          | 1600 × 1200 | 190,322 |
| `sunset.webp`   | [Eelco Böhtlingk](https://unsplash.com/photos/AJ5kS4yveT0) | [Beach at sunset](https://images.unsplash.com/photo-1596313943842-0bfd15113990)             | 1600 × 1006 | 125,600 |

The layout also reuses `coast.webp` by [Vincent Yap](https://unsplash.com/photos/b1jLR9n2er4) and `detail.webp` by [Regine Tholen](https://unsplash.com/photos/OSKCUpGVXv4), documented in [the preview notes](homepage-preview-credits.md).

The files are in `apps/web/static/home/preview/`. Each was downloaded on 15 December 2026, resized in proportion and encoded as lossy WebP, without cropping or retouching. The page crops them with editable settings, and opening a plate shows the whole photograph. The browser only loads the local copies.

Credits live here rather than in the editable layout so replacing images doesn’t leave stale attributions on the new page. No endorsement by the photographers is implied.
