import { pageHref, route } from '@atmo-dev/kit/page';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import { starterView } from '#lib/home/iterations/starter.ts';
import { leaves } from '#lib/page/layout.ts';
import { stickerViews } from '#lib/page/stickers.ts';
import { photoViews } from '#lib/page/section-photo.ts';
import { leafOf } from '#lib/page-editor/bridge.ts';
import { iconCid } from '#lib/page-editor/site-icons.ts';
import { did, handle, site } from './session.ts';
import { imageUrl } from './repo.ts';

// Draw the stored records, not the editor's draft. Reuse the homepage's offline Site adapter.
export function published(doc: PageDocument, path: string) {
	if (!doc.site.cid) return;
	const home = String(doc.site.value.home);
	const pages = doc.pages.map(({ rkey, value }) => ({
		uri: `at://${did}/page.atmo.page/${rkey}`,
		value: { ...value }
	}));
	const match = route(pages, home, path.slice(site.length) || '/');
	if (!match) return;
	const page = doc.pages[pages.findIndex((entry) => entry.uri === match.page.uri)];
	const { view, data } = starterView(
		{ ...doc, pages: [page] },
		{
			media: (url) => url,
			icon: imageUrl(iconCid(doc.site.value))
		}
	);
	const sections = page.value.sections ?? [];
	const leaf = (node: Parameters<typeof leafOf>[0]) => leafOf(node, doc, undefined, undefined);
	view.stickers = stickerViews(sections, leaf);
	view.sectionPhotos = [...photoViews(sections, leaf).values()];
	const icon = doc.site.value.icon?.image;
	if (icon) data.publication.icon = { ...icon, objectUrl: imageUrl(iconCid(doc.site.value)) };
	view.base = site;
	view.handle = data.handle = data.profile.handle = handle;
	view.canonical = location.href;
	view.icon = imageUrl(iconCid(doc.site.value, 'favicon'));
	const image = iconCid(page.value, 'openGraphImage') ?? iconCid(doc.site.value, 'openGraphImage');
	if (image)
		view.openGraphImage = `${location.origin}/img/feed_fullsize/plain/${did}/${image}@jpeg`;
	for (const item of doc.site.value.navigation ?? []) {
		const href = pageHref(pages, home, site, item.uri);
		if (href)
			view.navigation.push({ href, label: item.label, current: href === path, external: false });
	}
	for (const leaf of leaves(view.sections)) {
		if (leaf.body.kind === 'image' && leaf.item.cardType !== 'draw')
			leaf.body.src = imageUrl(leaf.body.src) ?? leaf.body.src;
		const href = String(leaf.item.cardData.href);
		if (href.startsWith('at://')) leaf.item.cardData.href = pageHref(pages, home, site, href) ?? '';
	}
	return { view, data };
}
