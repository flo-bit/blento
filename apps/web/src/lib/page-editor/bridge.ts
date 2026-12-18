/**
 * The thin adapter to Blento's renderer (spec E5 step 3): a node as the published site draws it,
 * through the `Item` bridge (`page/bridge/item.ts` → the card components). It goes when the renderer
 * track moves the views off `Item` (R4c+) and into the kit (R5a); then the editor draws nodes with
 * `page-view`'s `NodeView`.
 */
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { detectPlatform, platformsData } from '#lib/page/platforms.ts';
import { readNode, type AnyNode } from '#lib/page/bridge/item.ts';
import type { Leaf } from '#lib/page/types.ts';
import { feedNames, feedTitle, readFeed } from '../page/feed.ts';

/** Only the repository Look changes which GitHub source the server reads. Use the
 * resolved leaves so page/site defaults and explicit Auto follow the renderer. */
export function repositoryPreviews(leaves: Iterable<Leaf | null>): string[] {
	const ids: string[] = [];
	for (const leaf of leaves) {
		if (leaf?.item.cardType === 'githubContributors' && leaf.item.cardData.look === 'repository')
			ids.push(leaf.id);
	}
	return ids;
}

/** Empty lists offer a direct source action. Stored events still have their browser time cut. */
export function feedMessage(leaf: Leaf | null | undefined) {
	const body = leaf?.body;
	if (body?.kind === 'fallback') return body.description || 'Preview unavailable.';
	if (body?.kind === 'list' && !body.entries?.length && !body.events)
		return 'No entries to show yet.';
	return undefined;
}

/** A node as the published page draws it, with what the server read for it (`published`). */
export function leafOf(
	node: PageNode,
	doc: PageDocument,
	published: Leaf | undefined,
	pds: string | undefined,
	guest = false,
	pageTheme?: unknown,
	siteTheme: unknown = doc.site.value.theme
): Leaf | null {
	const read = readNode(structuredClone(node) as unknown as AnyNode, {
		lookThemes: { page: pageTheme, site: siteTheme },
		did: doc.did,
		todo: doc.tasks as never,
		platformHex: (platform) => platformsData[platform]?.hex,
		detectPlatform
	});
	if (!read) return null;
	const leaf = read.leaf;
	// Lists and documents keep what the server read; a card keeps its loaded data by id.
	if (published && published.body.kind === leaf.body.kind) {
		if (leaf.body.kind === 'list' || leaf.body.kind === 'document') leaf.body = published.body;
	}
	// A blob the image CDN does not serve (SVG): from the owner's PDS, shown through <img> only.
	if (leaf.body.kind === 'image' && !leaf.body.src.includes(':')) {
		leaf.body = {
			...leaf.body,
			src: pds
				? `${pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(doc.did)}&cid=${encodeURIComponent(leaf.body.src)}`
				: ''
		};
	}
	if (guest && leaf.item.cardType === 'grain-gallery') leaf.item.cardData.guestPreview = true;
	if (guest && node.generatedChildren) {
		const feed = readFeed(node);
		const legacy: Record<string, string> = {
			publicationList: feedNames.blog,
			upcomingEvents: feedNames.events,
			blueskyFeed: feedNames.posts,
			rssFeed: feedNames.rss
		};
		const title = feed ? feedTitle(feed) : legacy[read.kind];
		if (title)
			leaf.body = { kind: 'fallback', title, description: 'Your content appears after sign-in.' };
	}
	return leaf;
}
