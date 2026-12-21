/**
 * Card kinds of the `page.atmo` Bento editor: one definition per kind of card, shared by what the
 * page renders and what the editor edits.
 *
 * A kind says
 * - which node it is: `item.ts` (`readNode`) reads a node as a card of a kind, the same reading
 *   the published page uses;
 * - which node fields the card's settings decide (`parts`): the content, presentation, fallback,
 *   inputs and text style a card with these settings has. A changed setting is written into the
 *   node as the difference between the parts before and after it (`document.svelte.ts`), so fields
 *   the card does not know stay as they are;
 * - what a new card starts as: a blank card of the kind, with the parts of its first settings;
 * - how far it can be edited (`level`): its content, only its look (colour, caption, size), or only
 *   its cell.
 *
 * Settings are the card components' own (`cardData`), so the existing settings and creation
 * dialogs edit nodes without a legacy `Item` record in between. Pure: no network, no clock.
 */
import {
	appLinkUri,
	aspectRatio,
	authorFeed,
	datetime,
	fallback,
	HEADING_SIZES,
	ICON_PLATFORMS,
	imageSource,
	isBlob,
	isImageBlob,
	itemsBinding,
	latestRecord,
	listNode,
	OWNER,
	query,
	recordsBinding,
	repoRecords,
	TEXT_SIZES,
	toColor,
	toUri,
	TOOLS_ATMO,
	truncate,
	viewNode,
	webUrl
} from '@atmo-dev/kit/page';
import {
	drawingBlob,
	giphyPage,
	CONTRIBUTORS_PAGE,
	MAX_CONTRIBUTORS,
	type Todo
} from '@blento/legacy-migrate';
import type { AnyNode } from './item.ts';
import { ATMOCHI, petUri } from '../cards/atmochi/pet.ts';
import { FOR_MY, FOR_MY_COLLECTION } from '../cards/for-my/activity.ts';

type Data = Record<string, unknown>;

/** The node fields a card's settings decide, besides its caption, colour and cell. */
export interface Parts {
	kind?: 'leaf' | 'container';
	preset?: string;
	content?: Data;
	presentation?: Data;
	fallback?: Data;
	inputs?: Data[];
	generatedChildren?: Data;
	children?: Data[];
	layout?: Data;
	style?: Data;
}

export const PART_KEYS = [
	'kind',
	'preset',
	'content',
	'presentation',
	'fallback',
	'inputs',
	'generatedChildren',
	'children',
	'layout'
] as const;
/** Style keys a card's settings decide; `surface`, `color` and `rotation` are its look. */
export const TEXT_STYLE_KEYS = ['align', 'verticalAlign', 'textSize'] as const;

export interface PartsContext {
	did: string;
	/** The page key tasks are filed under. */
	page: string;
	/** The node's id. */
	node: string;
	/** What the write step still has to do for these parts (uploads, handles). */
	todo: Todo[];
}

/**
 * - `content`: the card's settings are edited.
 * - `look`: colour, caption and size; the content is shown as the page shows it.
 * - `cell`: moved, resized and removed only. Content this editor does not know.
 */
export type EditLevel = 'content' | 'look' | 'cell';

export interface CardKind {
	kind: string;
	/** The card component that draws and edits it (`#lib/cards`). */
	cardType: string;
	level: EditLevel;
	/**
	 * The node parts for these settings. A string: why the card cannot be stored as it is (an
	 * image card whose file is not uploaded yet); its node then keeps what it has.
	 */
	parts?: (data: Data, ctx: PartsContext) => Parts | string;
	/** Where the caption goes: the node's `label` (default), or `content.title` (Germ). */
	caption?: 'label' | 'title';
	/** True when the card is drawn as the page draws it rather than by its card component. */
	body?: (node: AnyNode, data: Data) => boolean;
	/** Settings the node holds that the renderer's reading leaves out (an SVG image's blob). */
	read?: (node: AnyNode) => Data;
	/** Settings panel for a kind without a card component of its own. */
	panel?: { name: string; allowSetColor?: boolean; canHaveLabel?: boolean };
}

// ---------------------------------------------------------------------------------------------
// Helpers

const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value.trim() !== '' ? value : undefined;
const int = (value: unknown): number | undefined =>
	typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

/** Drops undefined properties, as the stored records have none. */
function compact<T extends Data>(object: T): T {
	for (const key of Object.keys(object)) if (object[key] === undefined) delete object[key];
	return object;
}

const CONTENT = 'page.atmo.content#';
const PRESENTATION = 'page.atmo.presentation#';

function textStyle(data: Data, sizes: string[], fallbackSize?: number): Data {
	const size = int(data.textSize) ?? fallbackSize;
	return compact({
		align: { left: 'start', center: 'center', right: 'end' }[str(data.textAlign) ?? ''],
		verticalAlign: str(data.verticalAlign),
		textSize: size === undefined ? undefined : sizes[Math.min(Math.max(size, 0), sizes.length - 1)]
	});
}

/** A link, or the text it stands for when the link is not one a page may hold. */
function link(uriValue: unknown, title: string | undefined, appScheme = false): Parts {
	const uri = toUri(uriValue) ?? (appScheme ? appLinkUri(uriValue) : undefined);
	if (!uri) return { content: { $type: `${CONTENT}text`, text: title ?? 'Link' } };
	return { content: compact({ $type: `${CONTENT}link`, uri, title: truncate(title, 300) }) };
}

function embed(uriValue: unknown, provider: string | undefined, title?: unknown): Parts {
	const uri = webUrl(uriValue);
	if (!uri) return link(uriValue, str(title));
	return {
		content: compact({
			$type: `${CONTENT}embed`,
			uri,
			provider,
			title: truncate(str(title), 300)
		})
	};
}

/** The page's caption of a card that has a fallback: the label, else what the card is. */
const caption = (data: Data, title: string) => str(data.label) ?? title;

const DID_ACTOR = /^did:[a-z]+:[a-zA-Z0-9._:%-]{1,2048}$/;

/** The profile a pinned post card reads: the owner's, or a chosen account's (a DID). */
function pinnedParts(data: Data, ctx: PartsContext): Parts {
	const did = str(data.did);
	const actor = did && DID_ACTOR.test(did) ? did : undefined;
	const input = query('app.bsky.actor.getProfile', { actor: actor ?? OWNER });
	return {
		content: { $type: `${CONTENT}view`, input: input.name },
		// A repin is a change of the profile record: read it fresh rather than from a 5 minute copy.
		inputs: [{ ...input, freshness: { maxAge: 60 } }],
		fallback: fallback(
			caption(data, 'Pinned Bluesky post'),
			`https://bsky.app/profile/${actor ?? ctx.did}`
		)
	};
}

/** An AT URI as stored: a handle in it is resolved by the write step. */
function atUri(value: unknown, field: string, ctx: PartsContext): string | undefined {
	const uri = str(value);
	if (!uri || !/^at:\/\/[^/]+\/[^/]+\/[^/]+$/.test(uri)) return undefined;
	if (!uri.startsWith('at://did:')) {
		ctx.todo.push({ kind: 'resolveHandle', page: ctx.page, node: ctx.node, field, uri });
	}
	return uri;
}

function recordRef(
	data: Data,
	value: unknown,
	title: string,
	href: unknown,
	ctx: PartsContext
): Parts {
	const uri = atUri(value, 'content.uri', ctx);
	if (!uri) return link(href, caption(data, title));
	return {
		content: { $type: `${CONTENT}recordRef`, uri },
		fallback: toUri(href) ? fallback(caption(data, title), href) : undefined
	};
}

/** An image field as stored: a blob, or a task that uploads it. */
function image(
	source: unknown,
	field: string,
	ctx: PartsContext,
	extra: { aspectRatio?: unknown; alt?: string; icon?: boolean } = {}
): Data | undefined {
	if (isImageBlob(source)) {
		return compact({
			image: source,
			aspectRatio: extra.icon ? undefined : aspectRatio(extra.aspectRatio)
		});
	}
	if (isBlob(source)) {
		ctx.todo.push(
			compact({
				kind: 'reuploadBlob' as const,
				page: ctx.page,
				node: ctx.node,
				field,
				cid: source.ref.$link,
				mimeType: source.mimeType,
				aspectRatio: extra.icon ? undefined : aspectRatio(extra.aspectRatio)
			})
		);
		return undefined;
	}
	const url = imageSource(source);
	if (url) ctx.todo.push({ kind: 'uploadImage', page: ctx.page, node: ctx.node, field, url });
	return undefined;
}

/** A file picked in this session: stored once the save has uploaded it. */
const isLocalFile = (value: unknown) => !!obj(value).objectUrl || !!obj(value).blob;

// ---------------------------------------------------------------------------------------------
// Kinds

const text =
	(sizes: string[], heading: boolean): CardKind['parts'] =>
	(data) => ({
		content: {
			$type: `${CONTENT}text`,
			text: str(data.text) ?? (typeof data.text === 'string' ? data.text : ''),
			format: heading ? 'plain' : 'markdown'
		},
		presentation: heading ? { $type: `${PRESENTATION}heading` } : undefined,
		style: textStyle(data, sizes, heading ? 1 : undefined)
	});

const linkParts: CardKind['parts'] = (data, ctx) => {
	// A file picked for the preview is uploaded by the save; until then the link is stored without it.
	const parts = link(data.href, str(data.title), true);
	const content = parts.content!;
	if (content.$type !== `${CONTENT}link`) return parts;
	content.description = truncate(str(data.description), 3000);
	const before = ctx.todo.length;
	content.image = image(data.image, 'content.image', ctx, { aspectRatio: data.aspectRatio });
	const pending = ctx.todo.length > before;
	content.icon = image(data.favicon, 'content.icon', ctx, { icon: true });
	compact(content);
	if (data.showBackgroundImage && (content.image || pending)) {
		parts.presentation = { $type: `${PRESENTATION}image` };
	}
	return parts;
};

const imageParts: CardKind['parts'] = (data, ctx) => {
	const alt = str(data.alt);
	const href = toUri(data.href);
	const ratio = aspectRatio(data.aspectRatio);
	if (isImageBlob(data.image)) {
		const value = compact({ image: data.image, alt, aspectRatio: ratio });
		if (!href) return { content: { $type: `${CONTENT}image`, ...value } };
		return {
			content: { $type: `${CONTENT}link`, uri: href, image: value },
			presentation: { $type: `${PRESENTATION}image` }
		};
	}
	if (isBlob(data.image)) {
		// Stored with a non-image type (an SVG as XML): uploaded again by the write step.
		ctx.todo.push(
			compact({
				kind: 'reuploadBlob' as const,
				page: ctx.page,
				node: ctx.node,
				field: href ? 'content.image' : 'content',
				cid: data.image.ref.$link,
				mimeType: data.image.mimeType,
				alt,
				aspectRatio: ratio
			})
		);
		if (!href) {
			return {
				content: { $type: `${CONTENT}text`, text: truncate(str(data.title) ?? alt, 300) ?? 'Image' }
			};
		}
		return {
			content: { $type: `${CONTENT}link`, uri: href },
			presentation: { $type: `${PRESENTATION}image` }
		};
	}
	if (isLocalFile(data.image)) return 'the image is uploaded when the page is saved';
	const url = imageSource(data.image);
	if (url && !href && !/^https?:/i.test(url)) return 'an embedded image needs a link';
	if (!url) return 'an image card needs an image';
	ctx.todo.push(
		compact({
			kind: 'uploadImage' as const,
			page: ctx.page,
			node: ctx.node,
			field: 'content.image',
			url,
			alt
		})
	);
	return {
		content: { $type: `${CONTENT}link`, uri: href ?? url },
		presentation: { $type: `${PRESENTATION}image` }
	};
};

const icon = (data: Data): Parts => {
	const parts = link(data.href, str(data.title));
	const platform = str(data.platform);
	const color = ICON_PLATFORMS.has(platform ?? '')
		? undefined
		: toColor(str(data.color)?.replace(/^#?/, '#'));
	parts.presentation = compact({ $type: `${PRESENTATION}icon`, platform, color });
	return parts;
};

const repoList =
	(collection: string, limit: number, view: string): CardKind['parts'] =>
	() =>
		listNode(repoRecords(collection, limit), recordsBinding(view)) as Parts;

const kinds: CardKind[] = [
	// --- Core ---------------------------------------------------------------------------------
	{ kind: 'text', cardType: 'text', level: 'content', parts: text(TEXT_SIZES, false) },
	{ kind: 'section', cardType: 'section', level: 'content', parts: text(HEADING_SIZES, true) },
	{
		kind: 'fluid-text',
		cardType: 'fluid-text',
		level: 'content',
		parts: (data) => {
			const scale = Math.round(parseFloat(String(data.fontSize)) * 100);
			return {
				content: { $type: `${CONTENT}text`, text: str(data.text) ?? '', format: 'plain' },
				presentation: compact({
					$type: `${PRESENTATION}effect`,
					effect: 'fluid',
					scale: scale >= 1 && scale <= 100 ? scale : undefined
				})
			};
		}
	},
	{
		kind: 'link',
		cardType: 'link',
		level: 'content',
		parts: linkParts
	},
	{
		kind: 'image',
		cardType: 'image',
		level: 'content',
		parts: imageParts,
		read: (node) => {
			const content = obj(node.content);
			return content.$type === `${CONTENT}image`
				? { image: content.image, alt: str(content.alt) ?? '' }
				: {};
		},
		// An SVG: the image CDN does not serve it, so it is shown from the owner's repository.
		body: (_node, data) => obj(data.image).mimeType === 'image/svg+xml'
	},
	{ kind: 'bigsocial', cardType: 'bigsocial', level: 'content', parts: icon },
	{
		// A Germ DM link: a social icon whose caption is the link's title.
		kind: 'germ',
		cardType: 'bigsocial',
		level: 'content',
		caption: 'title',
		parts: (data) => icon({ ...data, title: str(data.label) ?? 'Message me on Germ' })
	},
	{
		kind: 'button',
		cardType: 'button',
		level: 'content',
		parts: (data) => {
			const title = str(data.text) ?? 'Link';
			const uri = toUri(data.href);
			const parts = uri ? link(uri, title) : { content: { $type: `${CONTENT}text`, text: title } };
			if (uri && parts.content) parts.content.description = truncate(str(data.description), 3000);
			parts.presentation = { $type: `${PRESENTATION}button` };
			return parts;
		}
	},
	{
		kind: 'mapLocation',
		cardType: 'mapLocation',
		level: 'content',
		parts: (data) => {
			const coordinate = (value: unknown) =>
				str(value) ?? (typeof value === 'number' ? `${value}` : '');
			const latitude = coordinate(data.lat);
			const longitude = coordinate(data.lon);
			if (!/^-?\d+(\.\d+)?$/.test(latitude) || !/^-?\d+(\.\d+)?$/.test(longitude)) {
				return 'a map needs a place';
			}
			const zoom = Math.round(parseFloat(String(data.zoom)));
			return {
				content: compact({
					$type: `${CONTENT}location`,
					latitude,
					longitude,
					name: truncate(str(data.name), 300),
					zoom: zoom >= 0 && zoom <= 22 ? zoom : undefined,
					openInMaps: data.linkToGoogleMaps ? true : undefined
				})
			};
		}
	},

	// --- Embeds: the provider's page URL -------------------------------------------------------
	{
		kind: 'youtubeVideo',
		cardType: 'youtubeVideo',
		level: 'content',
		parts: (data) =>
			embed(
				data.href ?? (data.youtubeId && `https://www.youtube.com/watch?v=${data.youtubeId}`),
				'youtube',
				data.title
			)
	},
	{
		kind: 'spotify-list-embed',
		cardType: 'spotify-list-embed',
		level: 'content',
		parts: (data) =>
			embed(
				str(data.spotifyType) && str(data.spotifyId)
					? `https://open.spotify.com/${data.spotifyType}/${data.spotifyId}`
					: data.href,
				'spotify',
				data.title
			)
	},
	{
		kind: 'apple-music-embed',
		cardType: 'apple-music-embed',
		level: 'content',
		parts: (data) =>
			embed(
				str(data.appleMusicStorefront) && str(data.appleMusicType) && str(data.appleMusicId)
					? `https://music.apple.com/${data.appleMusicStorefront}/${data.appleMusicType}/${data.appleMusicId}`
					: data.href,
				'appleMusic',
				data.title
			)
	},
	...(
		[
			['bandcamp-embed', 'bandcamp'],
			['soundcloud-embed', 'soundcloud']
		] as const
	).map(([cardType, provider]): CardKind => ({
		kind: cardType,
		cardType,
		level: 'content',
		parts: (data) => embed(data.href, provider, data.title)
	})),
	...['plyr-fm', 'plyr-fm-collection'].map((cardType): CardKind => ({
		kind: cardType,
		cardType,
		level: 'content',
		parts: (data) =>
			embed(str(data.href)?.replace('plyr.fm/embed/', 'plyr.fm/'), 'plyrfm', data.title)
	})),
	{
		kind: 'livestreamEmbed',
		cardType: 'livestreamEmbed',
		level: 'content',
		parts: (data) =>
			embed(
				str(data.href)?.replace('stream.place/embed/', 'stream.place/'),
				'streamplace',
				data.title
			)
	},
	{
		kind: 'gif',
		cardType: 'gif',
		level: 'content',
		parts: (data) => {
			const uri = giphyPage(data.url);
			if (!uri) return 'a GIF card needs a GIF from Giphy';
			return {
				content: compact({
					$type: `${CONTENT}embed`,
					uri,
					provider: 'giphy',
					title: truncate(str(data.alt), 300)
				})
			};
		}
	},
	{
		kind: 'embed',
		cardType: 'embed',
		level: 'content',
		parts: (data) => embed(data.href, undefined, data.title)
	},
	{
		// An embed without a provider this app plays: shown and edited as a link card.
		kind: 'embedLink',
		cardType: 'link',
		level: 'content',
		parts: (data) => embed(data.href, undefined, data.title)
	},

	// --- One record -----------------------------------------------------------------------------
	{
		kind: 'blueskyPost',
		cardType: 'blueskyPost',
		level: 'content',
		parts: (data, ctx) => recordRef(data, data.uri, 'Bluesky post', data.href, ctx)
	},
	{
		kind: 'event',
		cardType: 'event',
		level: 'content',
		parts: (data, ctx) => recordRef(data, data.uri, 'Event', data.href, ctx)
	},
	{
		kind: 'grain-gallery',
		cardType: 'grain-gallery',
		level: 'content',
		parts: (data, ctx) => recordRef(data, data.galleryUri, 'Photo gallery', data.href, ctx)
	},
	{
		kind: 'sembleCollection',
		cardType: 'sembleCollection',
		level: 'content',
		parts: (data, ctx) => {
			const handle = str(data.handle);
			const rkey = str(data.collectionRkey);
			const uri = handle && rkey ? `at://${handle}/network.cosmik.collection/${rkey}` : undefined;
			return recordRef(data, uri, 'Semble collection', data.href, ctx);
		}
	},
	{
		// A record shown as a link card (a feed generator): the page fills it in from the record,
		// so it is drawn as the page draws it; colour, caption and cell are edited.
		kind: 'recordLink',
		cardType: 'atmo',
		level: 'look',
		body: () => true,
		panel: { name: 'Bluesky feed', allowSetColor: true, canHaveLabel: true }
	},
	{
		kind: 'rpgActor',
		cardType: 'rpgActor',
		level: 'content',
		parts: (_data, ctx) => ({
			content: { $type: `${CONTENT}recordRef`, uri: `at://${ctx.did}/actor.rpg.sprite/self` }
		})
	},
	{
		// The owner's Atmochi pet (`pet/self`); apps that do not draw it link to Atmochi.
		kind: 'atmochiPet',
		cardType: 'atmochiPet',
		level: 'content',
		parts: (_data, ctx) => ({
			content: { $type: `${CONTENT}recordRef`, uri: petUri(ctx.did) },
			fallback: fallback('Atmochi pet', ATMOCHI)
		})
	},
	{
		kind: 'statusphere',
		cardType: 'statusphere',
		level: 'content',
		parts: (data) =>
			data.mode === 'statusphere'
				? (latestRecord('xyz.statusphere.status') as Parts)
				: {
						content: { $type: `${CONTENT}text`, text: str(data.emoji) ?? '🙂', format: 'plain' },
						style: { align: 'center', verticalAlign: 'center', textSize: '5xl' }
					}
	},
	{
		kind: 'bufoStatus',
		cardType: 'bufoStatus',
		level: 'content',
		parts: () => latestRecord('io.zzstoatzz.status.record') as Parts
	},
	{
		kind: 'latestLivestream',
		cardType: 'latestLivestream',
		level: 'content',
		parts: (data) =>
			latestRecord(
				'place.stream.livestream',
				toUri(data.href) ? fallback('Livestream', data.href) : undefined
			) as Parts
	},
	{
		// The newest activity, or the one picked (`uri`), such as a race.
		kind: 'forMyActivity',
		cardType: 'forMyActivity',
		level: 'content',
		parts: (data, ctx) => {
			const uri = str(data.uri);
			if (uri?.split('/')[3] === FOR_MY_COLLECTION) {
				return {
					content: { $type: `${CONTENT}recordRef`, uri: atUri(uri, 'content.uri', ctx) },
					fallback: fallback('Activity', FOR_MY)
				};
			}
			const parts = latestRecord(FOR_MY_COLLECTION, fallback('Latest activity', FOR_MY)) as Parts;
			// Another account's latest: `repo` is that account's DID, absent for the owner.
			const repo = str(data.repo);
			if (repo && DID_ACTOR.test(repo) && repo !== ctx.did) {
				const content = parts.content as Data;
				parts.content = { ...content, context: { ...(content.context as Data), repo } };
			}
			return parts;
		}
	},
	{
		kind: 'forMyWeek',
		cardType: 'forMyWeek',
		level: 'content',
		parts: (data, ctx) => {
			const input = repoRecords(FOR_MY_COLLECTION, 100);
			// Another account's week: `repo` is that account's DID, absent for the owner.
			const repo = str(data.repo);
			if (repo && DID_ACTOR.test(repo) && repo !== ctx.did) Object.assign(input.source, { repo });
			return listNode(
				input,
				recordsBinding('compact'),
				undefined,
				fallback('Activities', FOR_MY)
			) as Parts;
		}
	},

	// --- Lists ----------------------------------------------------------------------------------
	{
		kind: 'publicationList',
		cardType: 'publicationList',
		level: 'content',
		parts: () =>
			listNode(repoRecords('site.standard.document', 100), {
				$type: 'page.atmo.binding#documents'
			}) as Parts
	},
	{
		kind: 'latestPost',
		cardType: 'latestPost',
		level: 'content',
		parts: (data, ctx) =>
			listNode(
				authorFeed(OWNER, 2),
				itemsBinding('feed', 'post'),
				1,
				fallback(caption(data, 'Latest Bluesky post'), `https://bsky.app/profile/${ctx.did}`)
			) as Parts
	},
	{
		// The account's current pinned post: its profile is read on every render, so a repin shows
		// without an edit. Apps that do not draw it link to the profile.
		kind: 'pinnedPost',
		cardType: 'pinnedPost',
		level: 'content',
		parts: (data, ctx) => pinnedParts(data, ctx) as Parts
	},
	{
		kind: 'blueskyFeed',
		cardType: 'blueskyFeed',
		level: 'content',
		parts: (data, ctx) => {
			const actor = str(data.handle) ?? str(data.did);
			return listNode(
				authorFeed(actor ?? OWNER, 20),
				itemsBinding('feed', 'post'),
				undefined,
				fallback(caption(data, 'Bluesky posts'), `https://bsky.app/profile/${actor ?? ctx.did}`)
			) as Parts;
		}
	},
	{
		kind: 'friends',
		cardType: 'friends',
		level: 'content',
		parts: (data) => {
			const actors = (Array.isArray(data.friends) ? data.friends : []).filter(
				(friend): friend is string =>
					typeof friend === 'string' && /^(did:[a-z]+:\S+|[^\s:/]+\.[^\s:/]+)$/.test(friend)
			);
			if (!actors.length) return 'a friends card needs at least one account';
			return listNode(
				query('app.bsky.actor.getProfiles', { actors: actors.slice(0, 25) }),
				itemsBinding('profiles', 'profile')
			) as Parts;
		}
	},
	{
		kind: 'guestbook',
		cardType: 'guestbook',
		level: 'content',
		parts: (data, ctx) => {
			const uri = atUri(data.uri, 'inputs.0.source.params.uri', ctx);
			if (!uri) return link(data.href, caption(data, 'Guestbook'));
			return listNode(
				query('app.bsky.feed.getPostThread', { uri, depth: 1 }),
				itemsBinding('thread.replies', 'post'),
				undefined,
				toUri(data.href) ? fallback(caption(data, 'Guestbook'), data.href) : undefined
			) as Parts;
		}
	},
	{
		kind: 'recentPopfeedReviews',
		cardType: 'recentPopfeedReviews',
		level: 'content',
		parts: (_data, ctx) =>
			listNode(
				repoRecords('social.popfeed.feed.review', 100),
				recordsBinding('cover'),
				undefined,
				fallback('Reviews on Popfeed', `https://popfeed.social/profile/${ctx.did}`)
			) as Parts
	},
	...(
		[
			['recentTealFMPlays', 'fm.teal.alpha.feed.play', 99, 'compact'],
			['recentRockskyPlays', 'app.rocksky.scrobble', 99, 'compact'],
			['upcomingEvents', 'community.lexicon.calendar.event', 100, 'upcoming'],
			['upcomingRsvps', 'community.lexicon.calendar.rsvp', 100, 'upcoming'],
			['npmxLikes', 'dev.npmx.feed.like', 99, 'compact']
		] as const
	).map(([cardType, collection, limit, view]): CardKind => ({
		kind: cardType,
		cardType,
		level: 'content',
		parts: repoList(collection, limit, view)
	})),
	{
		kind: 'atprotocollections',
		cardType: 'atprotocollections',
		level: 'content',
		parts: (_data, ctx) => ({
			content: { $type: 'page.atmo.card#collections' },
			inputs: [
				{
					name: 'main',
					source: {
						$type: 'page.atmo.source#query',
						target: { $type: 'page.atmo.source#pds' },
						method: 'com.atproto.repo.describeRepo',
						params: { repo: OWNER }
					}
				}
			],
			fallback: fallback('Atmosphere apps', `https://pdsls.dev/at://${ctx.did}`)
		})
	},
	{
		kind: 'margin',
		cardType: 'margin',
		level: 'content',
		parts: (data, ctx) => ({
			kind: 'container',
			layout: { $type: 'page.atmo.layout#flow' },
			children: (['bookmark', 'annotation', 'highlight'] as const)
				.filter((kind) => data[`show${kind[0].toUpperCase()}${kind.slice(1)}s`] !== false)
				.map((kind) => ({
					id: `${ctx.node}-${kind}s`,
					kind: 'container',
					...listNode(repoRecords(`at.margin.${kind}`, 100), recordsBinding('compact'))
				}))
		})
	},

	// --- tools.atmo -----------------------------------------------------------------------------
	{
		kind: 'githubProfile',
		cardType: 'githubProfile',
		level: 'content',
		parts: (data) => {
			const user = str(data.user);
			if (!user) return link(data.href, 'GitHub');
			return viewNode(
				query('tools.atmo.api.getGithubProfile', { user }, TOOLS_ATMO),
				fallback(`${user} on GitHub`, data.href ?? `https://github.com/${user}`)
			) as Parts;
		}
	},
	{
		kind: 'githubContributors',
		cardType: 'githubContributors',
		level: 'content',
		parts: (data) => {
			const owner = str(data.owner);
			const repo = str(data.repo);
			if (!owner || !repo) return link(data.href, 'GitHub contributors');
			return listNode(
				query(
					'tools.atmo.api.getGithubContributors',
					{ owner, repo, limit: CONTRIBUTORS_PAGE },
					TOOLS_ATMO
				),
				itemsBinding('contributors', data.layout === 'cinema' ? 'cinema' : 'profile'),
				MAX_CONTRIBUTORS,
				fallback(
					`${owner}/${repo} contributors`,
					data.href ?? `https://github.com/${owner}/${repo}`
				)
			) as Parts;
		}
	},
	{
		kind: 'listenbrainzNowPlaying',
		cardType: 'listenbrainzNowPlaying',
		level: 'content',
		parts: (data) => {
			const user = str(data.username) ?? str(data.listenbrainzUsername);
			if (!user) return link(data.href, 'Now playing');
			return viewNode(
				query('tools.atmo.api.getListenbrainzNowPlaying', { user }, TOOLS_ATMO),
				fallback('Now playing', data.href ?? `https://listenbrainz.org/user/${user}`)
			) as Parts;
		}
	},
	{
		kind: 'listenbrainzRecentListens',
		cardType: 'listenbrainzRecentListens',
		level: 'content',
		parts: (data) => {
			const user = str(data.username) ?? str(data.listenbrainzUsername);
			if (!user) return link(data.href, 'Recent listens');
			return listNode(
				query('tools.atmo.api.getListenbrainzRecentListens', { user, limit: 50 }, TOOLS_ATMO),
				itemsBinding('listens', 'compact'),
				undefined,
				fallback('Recent listens', data.href ?? `https://listenbrainz.org/user/${user}`)
			) as Parts;
		}
	},
	{
		kind: 'rssFeed',
		cardType: 'rssFeed',
		level: 'content',
		parts: (data) => {
			const url = webUrl(data.href);
			if (!url) return 'an RSS card needs a feed URL';
			const limit = Math.min(Math.max(int(data.itemCount) ?? 5, 1), 50);
			return listNode(
				query('tools.atmo.api.getRssFeed', { url, limit }, TOOLS_ATMO),
				itemsBinding('items', data.showDescription === false ? 'compact' : 'card'),
				limit,
				fallback(str(data.title) ?? 'RSS feed', url)
			) as Parts;
		}
	},

	// --- atmo.page cards ------------------------------------------------------------------------
	{
		kind: 'clock',
		cardType: 'clock',
		level: 'content',
		parts: (data) => ({
			content: compact({ $type: 'page.atmo.card#clock', timezone: str(data.timezone) })
		})
	},
	{
		kind: 'countdown',
		cardType: 'countdown',
		level: 'content',
		parts: (data) => ({
			content: compact({ $type: 'page.atmo.card#countdown', target: datetime(data.targetDate) })
		})
	},
	{
		// A drawing is an SVG image (decision 56). Strokes drawn in this session are rendered into
		// it; a stored drawing has no strokes any more and is shown as its image.
		kind: 'draw',
		cardType: 'draw',
		level: 'content',
		body: (_node, data) => typeof data.strokesJson !== 'string',
		parts: (data, ctx) => {
			if (typeof data.strokesJson !== 'string') return {};
			const { svg, blob, aspectRatio: ratio } = drawingBlob(data.strokesJson, str(data.viewBox));
			ctx.todo.push({
				kind: 'uploadDrawing',
				page: ctx.page,
				node: ctx.node,
				field: 'content.image',
				cid: blob.ref.$link,
				svg
			});
			return {
				content: { $type: `${CONTENT}image`, image: blob, aspectRatio: ratio },
				presentation: { $type: `${PRESENTATION}image`, invertInDark: true }
			};
		}
	},
	{
		kind: 'vcard',
		cardType: 'vcard',
		level: 'content',
		parts: (data) => {
			const vcard = str(data.vcard);
			const title = str(data.displayName) ?? 'Contact';
			if (!vcard) return { content: { $type: `${CONTENT}text`, text: title } };
			return {
				content: {
					$type: `${CONTENT}link`,
					uri: `data:text/vcard;charset=utf-8,${encodeURIComponent(vcard)}`,
					title: truncate(title, 300)
				}
			};
		}
	},
	{
		kind: 'video',
		cardType: 'video',
		level: 'content',
		parts: (data) => {
			const nested = obj(data.video);
			const blob = isBlob(data.video) ? data.video : nested.video;
			if (!isBlob(blob) || !blob.mimeType.startsWith('video/')) {
				return 'the video is uploaded when the page is saved';
			}
			return {
				content: compact({
					$type: 'page.atmo.card#video',
					video: blob,
					aspectRatio: aspectRatio(data.aspectRatio) ?? aspectRatio(nested.aspectRatio)
				})
			};
		}
	},
	{
		// One picture or video picked from a Bluesky post, copied into the repository on save.
		kind: 'blueskyMedia',
		cardType: 'blueskyMedia',
		level: 'content',
		parts: (data, ctx) => {
			const picked = obj(data.image);
			const video = obj(data.video);
			const href = toUri(data.href) ?? `https://bsky.app/profile/${ctx.did}`;
			const url = webUrl(picked.fullsize) ?? webUrl(picked.thumb);
			if (url) {
				ctx.todo.push(
					compact({
						kind: 'uploadImage' as const,
						page: ctx.page,
						node: ctx.node,
						field: 'content.image',
						url,
						alt: truncate(str(picked.alt), 1000)
					})
				);
				return {
					content: { $type: `${CONTENT}link`, uri: href },
					presentation: { $type: `${PRESENTATION}image` }
				};
			}
			const playlist = /watch\/(did%3A[^/]+)\/([a-z0-9]+)\//.exec(str(video.playlist) ?? '');
			const author = playlist && decodeURIComponent(playlist[1]);
			if (playlist && author === ctx.did) {
				ctx.todo.push({
					kind: 'copyVideo',
					page: ctx.page,
					node: ctx.node,
					did: author,
					cid: playlist[2],
					mimeType: 'video/mp4'
				});
			}
			return link(href, str(video.alt) ?? 'Video on Bluesky');
		}
	},
	...(
		[
			['dino-game', 'Dino game'],
			['tetris', 'Tetris']
		] as const
	).map(([cardType]): CardKind => ({ kind: cardType, cardType, level: 'look' })),

	// --- What has no card component: shown as the page shows it --------------------------------
	{
		kind: 'list',
		cardType: 'atmo',
		level: 'look',
		body: () => true,
		panel: { name: 'List', allowSetColor: true, canHaveLabel: true }
	},
	{
		kind: 'group',
		cardType: 'atmo',
		level: 'look',
		body: () => true,
		panel: { name: 'Links', allowSetColor: true, canHaveLabel: true }
	},
	{
		kind: 'document',
		cardType: 'atmo',
		level: 'look',
		body: () => true,
		panel: { name: 'Document', allowSetColor: true, canHaveLabel: true }
	},
	{
		// Content this editor does not know, shown through its fallback: kept exactly as stored.
		kind: 'fallback',
		cardType: 'link',
		level: 'cell',
		body: () => true
	}
];

export const CARD_KINDS: ReadonlyMap<string, CardKind> = new Map(
	kinds.map((kind) => [kind.kind, kind])
);

/** What a node this editor cannot read at all is: moved and removed only. */
export const UNKNOWN: CardKind = {
	kind: 'unknown',
	cardType: 'atmo',
	level: 'cell',
	body: () => true
};

/** The kind a node was read as (`readNode`), or `UNKNOWN`. */
export const kindOf = (kind: string | undefined): CardKind =>
	(kind && CARD_KINDS.get(kind)) || UNKNOWN;

/** The kind a new card of a type is created as. */
export function kindForNew(cardType: string, data: Data): CardKind | undefined {
	if (cardType === 'bigsocial' && data.platform === 'germ') return CARD_KINDS.get('germ');
	const kind = CARD_KINDS.get(cardType);
	return kind?.cardType === cardType && kind.parts ? kind : undefined;
}

/** The card types a new card can be made of: every one with a kind of its own. */
export const isCreatable = (cardType: string): boolean => !!kindForNew(cardType, {});
