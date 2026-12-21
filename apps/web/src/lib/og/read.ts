/**
 * What a share card shows, read from the site's own records: the stored `page.atmo` nodes of
 * the page, the site record and the owner's profile. Pure and synchronous: no network, nothing
 * a third party serves. Images are blobs of the owner's repository only.
 */
import type { PageNode } from '@atmo-dev/kit/page';
import { detectPlatform, platformsData } from '#lib/page/platforms.ts';
import { isSticker } from '#lib/page/stickers.ts';
import { isSectionPhoto, photoLook } from '#lib/page/section-photo.ts';
import { sectionLook } from '#lib/page/section-look.ts';
import type { ImageRef, ShareContent, Tile } from './card.ts';
import { blobRef, clean, label as literal, markdownBlocks } from '#lib/page/share-content.ts';
import { printedIdentity } from '#lib/page/miniature-rows.ts';
import {
	openingDetails,
	showsIdentity,
	storedMiniature,
	storedSplitLeaves
} from '#lib/page/miniature.ts';
import { shownSplitLeaves } from '#lib/page/miniature-split.ts';
import { miniCard } from '#lib/page/cards/miniature.ts';
import { readHeader } from '#lib/page/header.ts';
import type { AnyNode } from '#lib/page/bridge/item.ts';
export { blobRef } from '#lib/page/share-content.ts';

type Data = Record<string, unknown>;
type Node = Data & { id?: string; children?: Node[]; style?: unknown; preset?: string };
const obj = (value: unknown): Data =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value.trim() !== '' ? value : undefined;
const typeOf = (value: unknown) => str(obj(value).$type);
const C = 'page.atmo.content#';
const P = 'page.atmo.presentation#';
/** `page.atmo.defs#image`: `{ image: blob }`. */
const defImage = (value: unknown) => blobRef(obj(value).image);

function host(uri: string): string {
	try {
		const url = new URL(uri);
		return /^https?:$/.test(url.protocol) ? url.hostname.replace(/^www\./, '') : '';
	} catch {
		return '';
	}
}

export interface ShareSource {
	site: unknown;
	/** The page shown at the shared address. */
	page: unknown;
	/** For raw, converted legacy pages only. Never run on migrated records. */
	repair?: (children: AnyNode[]) => void;
	/** The owner's Bluesky profile, for what the site leaves to it. */
	profile?: { displayName?: string; description?: string; avatar?: ImageRef; banner?: ImageRef };
	handle?: string;
	/** The site's own domain, when it has one. */
	domain?: string;
	/** An item page's document (`site.standard.document`), already read for the page. */
	document?: { title?: string; description?: string; cover?: ImageRef; publishedAt?: string };
}

const MAX_TILES = 8;
const MAX_LINKS = 6;

export function readShare(source: ShareSource, phone = false): ShareContent {
	const site = obj(source.site);
	const page = obj(source.page);
	const profile = source.profile ?? {};
	const identity = clean(str(site.name) ?? str(profile.displayName) ?? source.handle, 128);
	const description =
		typeof site.description === 'string'
			? site.description
			: (str(profile.description) ?? undefined);
	const sections = (Array.isArray(page.sections) ? page.sections : []) as Node[];
	const visible = sections.filter((node) => !sectionLook(node).hidden);
	// Backgrounds are separate top-level image records, not children of their target.
	const targets = new Set(
		visible.filter((node) => !isSectionPhoto(node) && !isSticker(node)).map((node) => node.id)
	);

	const photos: ImageRef[] = [];
	const tiles: Tile[] = [];
	const links: ShareContent['links'] = [];
	let hero: ImageRef | undefined;
	// Identity is decided from the page's own visible top-level profile and header, before
	// and apart from the capped walk below: the content budget is never an identity decision.
	const profileNode = visible.find((node) => typeOf(node.content) === `${C}profile`);
	const identityShown = showsIdentity(readHeader(page.theme), !!profileNode);
	// The actor banner decorates a profile the page shows. An empty page keeps its default.
	// Show picture is about the avatar alone.
	const profileShown = sections.length === 0 || (!!profileNode && identityShown);
	// Never with Profile Off, a hidden header, no visible profile at all, or Show picture off.
	const profilePicture = identityShown && obj(profileNode?.style).hidePicture !== true;
	const seen = new Set<string>();
	const photo = (ref: ImageRef | undefined) => {
		if (!ref || seen.has(ref.cid)) return;
		seen.add(ref.cid);
		photos.push(ref);
		return ref;
	};

	function leaf(node: Node) {
		const content = obj(node.content);
		const presentation = typeOf(node.presentation);
		switch (typeOf(content)) {
			case `${C}image`: {
				const ref = photo(defImage(content));
				if (ref) tiles.push({ kind: 'photo', image: ref });
				return;
			}
			case `${C}text`: {
				const raw = str(content.text) ?? '';
				// Markdown that opens with a heading: the heading is the tile's title.
				// Read whole, then split: printed words only, never a target, address or markup.
				const blocks = markdownBlocks(raw);
				const lead = !!blocks[0]?.heading && /^\s*#{1,6}\s+.+\n/.test(raw);
				const rest = (lead ? blocks.slice(1) : blocks).map((block) => block.text).join(' ');
				const title = lead ? clean(blocks[0].text, 80) : undefined;
				const text = clean(rest, 200);
				if (!title && text.length < 2) return;
				const heading = presentation === `${P}heading` || (!!title && !text);
				if (presentation === `${P}button`) tiles.push({ kind: 'accent', text: title ?? text });
				else if (heading) tiles.push({ kind: 'text', text: title ?? text, heading: true });
				else tiles.push({ kind: 'text', text, ...(title && { title }) });
				return;
			}
			case `${C}link`: {
				const uri = str(content.uri) ?? '';
				if (uri.startsWith('data:')) return;
				const title = literal(str(content.title), 80);
				const platform = detectPlatform(uri) ?? undefined;
				const known =
					platform && platform !== 'mail' && platformsData[platform] ? platform : undefined;
				if (presentation === `${P}icon`) {
					if (!known) return;
					const color = platformsData[known]?.hex;
					tiles.push({ kind: 'social', platform: known, ...(color && { color: `#${color}` }) });
					links.push({
						title: title || platformsData[known].title,
						host: host(uri),
						platform: known
					});
					return;
				}
				const image = defImage(content.image);
				if (presentation === `${P}image` && image && !title) {
					photo(image);
					tiles.push({ kind: 'photo', image });
					return;
				}
				const label = title || host(uri);
				if (!label) return;
				links.push({ title: label, host: host(uri), ...(known && { platform: known }) });
				tiles.push({
					kind: 'link',
					title: label,
					host: host(uri),
					...(image && { image }),
					...(known && { platform: known })
				});
				return;
			}
			case `${C}profile`:
				return;
			default: {
				// A node this renderer does not know: its stored fallback, as the page shows it.
				const fallback = obj(node.fallback);
				const title = literal(str(fallback.title), 80);
				const uri = str(fallback.uri) ?? '';
				if (title && /^https?:/.test(uri)) {
					links.push({ title, host: host(uri) });
					tiles.push({ kind: 'link', title, host: host(uri) });
				}
			}
		}
	}

	const lookThemes = { site: site.theme, page: page.theme };
	// A Split only renders its selected slots. Explicit layouts must not collect
	// displaced words, unrendered links, or a button's destination as a label.
	function split(children: Node[]) {
		for (const leaf of shownSplitLeaves(storedSplitLeaves(children as AnyNode[], lookThemes))) {
			const { cardType, cardData } = leaf.item;
			if (cardType === 'image') {
				const ref = photo(blobRef(cardData?.image));
				if (ref) tiles.push({ kind: 'photo', image: ref });
			} else if (cardType === 'button') {
				const title = clean(str(cardData?.text), 80);
				if (!title) continue;
				links.push({ title, host: '' });
				tiles.push({ kind: 'accent', text: title });
			} else if (leaf.splitSide) {
				const card = miniCard(leaf);
				if (card.kind === 'text' && card.text)
					tiles.push({ kind: 'text', text: card.text, heading: card.heading });
			} else {
				const text = clean(str(cardData?.text), 200);
				if (text) tiles.push({ kind: 'text', text, heading: cardType === 'section' });
			}
		}
	}

	let gridTiles = 0;
	function walk(nodes: Node[], depth = 0, grid = false) {
		for (const node of nodes) {
			if (depth > 6 || tiles.length > 40) return;
			if (isSticker(node) || sectionLook(node).hidden) continue;
			if (isSectionPhoto(node)) {
				const look = photoLook(node as PageNode);
				if (look && targets.has(look.target)) photo(defImage(obj(node.content)));
				continue;
			}
			const children = Array.isArray(node.children) ? node.children : undefined;
			if (node.preset === 'split' && children) {
				if (!node.generatedChildren) split(children);
				continue;
			}
			if (node.preset === 'hero' && children) {
				const first = children.find(
					(c) => !sectionLook(c).hidden && typeOf(obj(c).content) === `${C}image`
				);
				hero ??= photo(defImage(obj(first?.content)));
			}
			// A generated list draws records the page reads elsewhere: its static children only.
			if (children?.length)
				walk(children, depth + 1, typeOf(node.layout) === 'page.atmo.layout#grid');
			else {
				const before = tiles.length;
				leaf(node);
				if (grid) gridTiles += tiles.length - before;
			}
		}
	}
	walk(visible);

	const doc = source.document;
	const found = !doc && storedMiniature(visible as AnyNode[], lookThemes, phone, source.repair);
	const title = clean(doc?.title ?? str(page.title), 160) || undefined;
	const pageDescription = str(page.description);
	// A Text masthead that only repeats the identity is no opening of its own.
	const details =
		found &&
		openingDetails(
			found,
			title ?? (identity || clean(source.domain, 128)),
			pageDescription ?? description,
			// The same forms the published view's "Page · Site" title and description have.
			printedIdentity(
				// The published view's own title: “Page · Site”, or the site alone.
				[title, identity || clean(source.domain, 128)].filter(Boolean).join(' · '),
				pageDescription ?? description
			)
		);
	const opening = !!details && Object.keys(details).length > 0;
	const name = identity || (opening ? clean(source.domain, 128) : 'atmo.page');
	const picture = defImage(site.icon) ?? profile.avatar;
	const avatar = picture && profilePicture ? { ...picture, avatar: true } : undefined;
	const banner = profile.banner;
	return {
		name,
		...(title && title !== name && { title }),
		...(clean(doc?.description ?? pageDescription ?? description, 300) && {
			description: clean(doc?.description ?? pageDescription ?? description, 300)
		}),
		...((source.domain || source.handle) && {
			address: source.domain ?? `@${source.handle}`
		}),
		...(avatar && { avatar }),
		...(banner && profileShown && { banner }),
		photos: photos.slice(0, 8),
		tiles: tiles.slice(0, MAX_TILES),
		links: links.slice(0, MAX_LINKS),
		...(hero && { hero }),
		...(opening && details),
		...(gridTiles && { gridTiles: Math.min(gridTiles, MAX_TILES) }),
		...(doc && {
			article: {
				...(doc.cover && { cover: doc.cover }),
				...(doc.publishedAt && { date: formatDate(doc.publishedAt) })
			}
		})
	};
}

function formatDate(iso: string): string | undefined {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return undefined;
	return date.toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
}
