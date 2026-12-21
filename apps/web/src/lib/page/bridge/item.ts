/**
 * A `page.atmo` node as something the existing card components can draw: the legacy `Item` shape
 * (`cardType` + `cardData` + grid cell). This is the inverse of `cardMappers` in
 * `@blento/legacy-migrate`, so a site converted on read looks as it does today. Pure.
 *
 * New content that has no legacy card (generic lists, documents, unknown types with a fallback)
 * gets a `body` of its own instead.
 */
import { TILES, type Todo } from '@blento/legacy-migrate';
import { articleStyle } from '../article.ts';
import { tilePointer } from '../webtile.ts';
import { nodeColor } from '../theme.ts';
import { configuredFeed } from '../feed.ts';
import { splitSide } from '../split.ts';
import type { Item, Leaf } from '../types.ts';
import { readFrame } from '../image-frame.ts';
import { blobRef, playerProvider, playerTitle } from '../share-content.ts';
import { coverField, snapshotOf as eventSnapshot } from '../cards/event/snapshot.ts';
import { snapshotField, snapshotOf } from '../cards/atlas/snapshot.ts';
import { storedSong } from '../cards/music/address.ts';
import { canonicalPlyr } from '../cards/plyr/canonical.ts';
import { AUTO, explicitLook, inheritedLook, readLook, type LookThemes } from '../look.ts';
import { iconHex, isSocialGroup, readSocial, SOCIAL_PRESET } from '../social.ts';
import type { PageNode } from '@atmo-dev/kit/page';
import { PET_COLLECTION, petUri } from '../cards/atmochi/pet.ts';

type Data = Record<string, unknown>;
export type AnyNode = Data & { id: string; children?: AnyNode[] };

export interface ItemContext {
	lookThemes?: LookThemes;
	did: string;
	/** What the write step still has to do for this page; applied in memory here. */
	todo: Todo[];
	/** Brand colours of the social icons, by platform. */
	platformHex: (platform: string) => string | undefined;
	detectPlatform: (url: string) => string | null;
}

const CONTENT = 'page.atmo.content#';
const CARD = 'page.atmo.card#';
const PRESENTATION = 'page.atmo.presentation#';
const BSKY = 'https://public.api.bsky.app';
const TOOLS = 'https://api.atmo.tools';

const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value !== '' ? value : undefined;
const typeOf = (value: unknown): string | undefined => str((value as Data | undefined)?.$type);
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

const TEXT_SIZES = ['lg', 'xl', '2xl', '3xl', '4xl', '5xl'];
const HEADING_SIZES = ['lg', '2xl', '4xl', '5xl'];
const ALIGN: Record<string, string> = { center: 'center', end: 'right' };
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f)+$/u;

function textData(node: AnyNode, sizes: string[]): Data {
	const style = obj(node.style);
	const size = sizes.indexOf(String(style.textSize));
	return {
		text: obj(node.content).text,
		textAlign: ALIGN[String(style.align)],
		verticalAlign: str(style.verticalAlign),
		textSize: size >= 0 ? size : undefined
	};
}

const blobOf = (image: unknown): unknown => obj(image).image;

/**
 * A blob that the write step will upload again with an image type (`reuploadBlob`): until then
 * it is shown from where it is, by its CID.
 */
function pendingBlob(ctx: ItemContext, node: string, field: string) {
	const task = ctx.todo.find(
		(entry) => entry.kind === 'reuploadBlob' && entry.node === node && entry.field === field
	) as Extract<Todo, { kind: 'reuploadBlob' }> | undefined;
	return (
		task && {
			task,
			blob: { $type: 'blob', ref: { $link: task.cid }, mimeType: task.mimeType, size: 0 }
		}
	);
}

function hostname(uri: string): string {
	try {
		return new URL(uri).hostname;
	} catch {
		return '';
	}
}

/** A stored AT URI split into its parts. */
function atParts(uri: unknown) {
	const match = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(str(uri) ?? '');
	return match ? { repo: match[1], collection: match[2], rkey: match[3] } : undefined;
}

/**
 * `kind`: the card kind (`kinds.ts`) the node was read as, when it is not the card type itself. A
 * few card types are read from more than one node shape (a link card from an embed without a
 * provider, or from a record's fallback), and those shapes are edited differently.
 */
type Card = { cardType: string; cardData: Data; color?: string; kind?: string };
type Body = Leaf['body'];
type Mapped = Card | { body: Body; cardType?: string; kind: string } | null;

const card = (cardType: string, cardData: Data = {}, color?: string, kind?: string): Card => ({
	cardType,
	cardData,
	color,
	kind
});

function fallbackOf(node: AnyNode): Mapped {
	const fallback = obj(node.fallback);
	const title = str(fallback.title);
	if (!title) return null;
	const description = str(fallback.description);
	const href = str(fallback.uri);
	// With a link it is a link card; without one, a plain text card.
	if (href)
		return card(
			'link',
			{ href, title, description, domain: hostname(href) },
			undefined,
			'fallback'
		);
	return { body: { kind: 'fallback', title, description }, kind: 'fallback' };
}

function embed(content: Data): Mapped {
	const uri = str(content.uri) ?? '';
	const title = str(content.title);
	let url: URL;
	try {
		url = new URL(uri);
	} catch {
		return null;
	}
	const song = storedSong(content);
	if (song) return card(song.cardType, song.settings);
	switch (content.provider) {
		case 'youtube': {
			const id =
				url.searchParams.get('v') ??
				/(?:youtu\.be\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/.exec(uri)?.[1];
			if (!id) break;
			return card('youtubeVideo', {
				youtubeId: id,
				href: uri,
				poster: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
				showInline: true
			});
		}
		case 'spotify': {
			const match = /^\/(album|playlist)\/([A-Za-z0-9]+)/.exec(url.pathname);
			if (!match) break;
			return card('spotify-list-embed', { spotifyType: match[1], spotifyId: match[2], href: uri });
		}
		case 'appleMusic': {
			const match = /^\/([a-z]{2})\/(album|playlist)\/(?:[^/]+\/)?([A-Za-z0-9.-]+)/.exec(
				url.pathname
			);
			if (!match) break;
			return card('apple-music-embed', {
				appleMusicStorefront: match[1],
				appleMusicType: match[2],
				appleMusicId: match[3],
				href: uri
			});
		}
		case 'bandcamp':
			return card('bandcamp-embed', { href: uri });
		case 'soundcloud':
			return card('soundcloud-embed', { href: uri });
		case 'plyrfm': {
			const canonical = canonicalPlyr(uri);
			if (canonical) return card(canonical.cardType, { href: canonical.href });
			const track = /^\/track\/(\d+)/.exec(url.pathname);
			if (track) return card('plyr-fm', { href: `https://plyr.fm/embed/track/${track[1]}` });
			const playlist = /^\/playlist\/([a-f0-9-]+)/i.exec(url.pathname);
			const album = /^\/(?:u\/([^/]+)\/album|album\/([^/]+))\/([^/?#]+)/.exec(url.pathname);
			const src = playlist
				? `https://plyr.fm/embed/playlist/${playlist[1]}`
				: album
					? `https://plyr.fm/embed/album/${album[1] ?? album[2]}/${album[3]}`
					: undefined;
			if (src) return card('plyr-fm-collection', { href: src });
			break;
		}
		case 'streamplace':
			if (url.hostname !== 'stream.place') break;
			return card('livestreamEmbed', {
				href: `https://stream.place/embed${url.pathname}`
			});
		case 'giphy': {
			const id = /^\/gifs\/(?:.*-)?([A-Za-z0-9]+)$/.exec(url.pathname)?.[1];
			if (!id) break;
			return card('gif', { url: `https://media.giphy.com/media/${id}/giphy.mp4`, alt: title });
		}
	}
	// Not on this renderer's list: a plain link, never a frame.
	return card(
		'link',
		{ href: uri, title: title ?? url.hostname, domain: url.hostname },
		undefined,
		'embedLink'
	);
}

function link(node: AnyNode, ctx: ItemContext): Mapped {
	const content = obj(node.content);
	const presentation = typeOf(node.presentation);
	const uri = str(content.uri) ?? '';
	const title = str(content.title);
	const pending = (field: string) =>
		ctx.todo.find(
			(task) => task.kind === 'uploadImage' && task.node === node.id && task.field === field
		) as Extract<Todo, { kind: 'uploadImage' }> | undefined;
	const reupload = pendingBlob(ctx, node.id, 'content.image');
	const image = blobOf(content.image) ?? reupload?.blob ?? pending('content.image')?.url;
	// The migration's stand-in link for media from a post that had no link of its own.
	const standIn = uri === `https://bsky.app/profile/${ctx.did}`;

	if (uri.startsWith('data:text/vcard')) {
		let vcard = '';
		try {
			vcard = decodeURIComponent(uri.slice(uri.indexOf(',') + 1));
		} catch {
			// An unreadable contact card shows its name only.
		}
		return card('vcard', { vcard, displayName: title });
	}
	if (presentation === `${PRESENTATION}button`)
		return card('button', { text: title, href: uri, description: str(content.description) });
	if (presentation === `${PRESENTATION}icon`) {
		const stored = str(obj(node.presentation).platform);
		const platform =
			stored && ctx.platformHex(stored) ? stored : (ctx.detectPlatform(uri) ?? undefined);
		const tile = iconHex(obj(node.presentation).color);
		const icon =
			blobOf(content.icon) ??
			pendingBlob(ctx, node.id, 'content.icon')?.blob ??
			pending('content.icon')?.url;
		if (!platform && (tile || icon)) {
			// A platform this app has no icon for: the coloured tile with its label, as before.
			return card('bigsocial', { platform: stored, href: uri, color: tile, title, icon });
		}
		if (platform) {
			// The Germ card's caption became the link's title; that card had no surface of its own.
			const germ = platform === 'germ';
			return card(
				'bigsocial',
				{
					platform,
					href: uri,
					color: tile ?? ctx.platformHex(platform),
					title,
					icon,
					label: germ ? title : undefined
				},
				germ ? 'transparent' : undefined,
				germ ? 'germ' : undefined
			);
		}
	}
	if (presentation === `${PRESENTATION}image` && image) {
		// A link shown as its image. With a title it is a link card with a background image.
		if (title) {
			return card('link', {
				href: uri,
				title,
				domain: hostname(uri),
				image,
				showBackgroundImage: true
			});
		}
		const task = pending('content.image');
		if (task && /^https:\/\/cdn\.bsky\.app\//.test(task.url)) {
			// A picture picked from a Bluesky post, shown as that card shows it until it is uploaded.
			return card('blueskyMedia', {
				image: { fullsize: task.url, alt: task.alt ?? '' },
				href: standIn ? undefined : uri
			});
		}
		return card('image', {
			image,
			alt: str(obj(content.image).alt) ?? task?.alt ?? reupload?.task.alt ?? '',
			// An external image without a link of its own points at itself.
			href: task && (task.url === uri || standIn) ? '' : uri
		});
	}
	const video = ctx.todo.find((task) => task.kind === 'copyVideo' && task.node === node.id) as
		Extract<Todo, { kind: 'copyVideo' }> | undefined;
	if (video) {
		// A Bluesky video that the write step will copy; until then it plays from the video service.
		const watch = `https://video.bsky.app/watch/${encodeURIComponent(video.did)}/${video.cid}`;
		return card('blueskyMedia', {
			video: {
				playlist: `${watch}/playlist.m3u8`,
				thumbnail: `${watch}/thumbnail.jpg`,
				alt: title
			},
			href: standIn ? undefined : uri
		});
	}
	return card('link', {
		href: uri,
		title,
		description: str(content.description),
		domain: hostname(uri),
		image,
		favicon:
			blobOf(content.icon) ??
			pendingBlob(ctx, node.id, 'content.icon')?.blob ??
			pending('content.icon')?.url
	});
}

const RECORD_CARDS: Record<string, (uri: string, node: AnyNode) => Card> = {
	'app.bsky.feed.post': (uri, node) =>
		card('blueskyPost', { uri, href: str(obj(node.fallback).uri) }),
	'community.lexicon.calendar.event': (uri) => card('event', { uri }),
	'social.grain.gallery': (uri, node) =>
		card('grain-gallery', { galleryUri: uri, href: str(obj(node.fallback).uri) }),
	'actor.rpg.sprite': () => card('rpgActor'),
	// A link card to the feed; the view builder fills in its name, avatar and description.
	'app.bsky.feed.generator': (uri, node) => {
		const parts = atParts(uri)!;
		const href =
			str(obj(node.fallback).uri) ?? `https://bsky.app/profile/${parts.repo}/feed/${parts.rkey}`;
		return card(
			'link',
			{ href, title: str(obj(node.fallback).title) ?? 'Bluesky feed', domain: hostname(href) },
			undefined,
			'recordLink'
		);
	},
	'network.cosmik.collection': (uri, node) =>
		card('sembleCollection', {
			handle: atParts(uri)!.repo,
			collectionRkey: atParts(uri)!.rkey,
			href: str(obj(node.fallback).uri)
		})
};

const LATEST_CARDS: Record<string, (node: AnyNode) => Card> = {
	'xyz.statusphere.status': () => card('statusphere', { mode: 'statusphere' }),
	'io.zzstoatzz.status.record': () => card('bufoStatus'),
	'place.stream.livestream': (node) =>
		card('latestLivestream', { href: str(obj(node.fallback).uri) })
};

function recordRef(node: AnyNode, ctx: ItemContext): Mapped {
	const content = obj(node.content);
	const context = obj(content.context);
	if (typeOf(context) === 'page.atmo.source#latestRecord') {
		return LATEST_CARDS[String(context.collection)]?.(node) ?? fallbackOf(node);
	}
	const collection =
		typeOf(context) === 'page.atmo.source#routeRecord'
			? str(context.collection)
			: atParts(content.uri)?.collection;
	if (collection === 'site.standard.document' && articleStyle(node as unknown as PageNode)) {
		const preview = obj(node.fallback);
		const href = str(preview.uri) ?? '';
		const task = ctx.todo.find(
			(t) => t.kind === 'uploadImage' && t.node === node.id && t.field === 'fallback.image'
		);
		return card('link', {
			href,
			domain: hostname(href),
			title: str(preview.title),
			description: str(preview.description),
			image: blobOf(preview.image) ?? (task?.kind === 'uploadImage' ? task.url : undefined)
		});
	}
	// Filled in by the view builder, which reads the record.
	if (collection === 'site.standard.document')
		return { body: { kind: 'document', document: null }, kind: 'document' };
	if (typeOf(context)) return fallbackOf(node);
	if (collection === PET_COLLECTION)
		return content.uri === petUri(ctx.did) ? card('atmochiPet') : fallbackOf(node);
	return (
		(collection ? RECORD_CARDS[collection]?.(String(content.uri), node) : null) ?? fallbackOf(node)
	);
}

const REPO_LISTS: Record<string, string> = {
	'fm.teal.alpha.feed.play': 'recentTealFMPlays',
	'app.rocksky.scrobble': 'recentRockskyPlays',
	'community.lexicon.calendar.event': 'upcomingEvents',
	'community.lexicon.calendar.rsvp': 'upcomingRsvps',
	'dev.npmx.feed.like': 'npmxLikes',
	'social.popfeed.feed.review': 'recentPopfeedReviews'
};

const sourceOf = (node: AnyNode): Data => {
	const name = obj(node.generatedChildren).input ?? obj(node.content).input;
	const inputs = Array.isArray(node.inputs) ? (node.inputs as Data[]) : [];
	return obj(inputs.find((input) => input.name === name)?.source);
};
const at = (source: Data, origin: string) =>
	String(obj(source.target).uri ?? '').replace(/\/$/, '') === origin;
const isOwner = (value: unknown) => typeOf(value) === 'page.atmo.source#ownerDid';

/** A list whose source the app has a card for; otherwise a generic list. */
function list(node: AnyNode): Mapped {
	const source = sourceOf(node);
	const generated = obj(node.generatedChildren);
	const binding = obj(generated.binding);
	const params = obj(source.params);
	const fallback = obj(node.fallback);
	const generic: Mapped = { body: { kind: 'list', entries: [] }, kind: 'list' };
	if (configuredFeed(node as unknown as PageNode)) return generic;

	if (typeOf(source) === 'page.atmo.source#repoRecords') {
		if (source.repo) return generic;
		const collection = String(source.collection);
		if (collection === 'site.standard.document') {
			// The legacy card: every document of the account, linking to where it is published.
			return binding.publication || binding.itemPage || generated.maxItems
				? generic
				: card('publicationList');
		}
		// A count of its own: a list section (the editor's), not one of the older cards.
		return REPO_LISTS[collection] && !generated.maxItems ? card(REPO_LISTS[collection]) : generic;
	}
	if (typeOf(source) !== 'page.atmo.source#query') return generic;
	const method = `${at(source, BSKY) ? 'bsky' : at(source, TOOLS) ? 'tools' : 'other'}:${source.method}`;
	switch (method) {
		case 'bsky:app.bsky.feed.getAuthorFeed': {
			if (params.filter !== 'posts_no_replies') return generic;
			if (isOwner(params.actor) && generated.maxItems === 1) return card('latestPost');
			if (generated.maxItems) return generic;
			const actor = str(params.actor);
			return card(
				'blueskyFeed',
				isOwner(params.actor) ? {} : actor?.startsWith('did:') ? { did: actor } : { handle: actor }
			);
		}
		case 'bsky:app.bsky.feed.getPostThread':
			return card('guestbook', { uri: str(params.uri), href: str(fallback.uri) });
		case 'bsky:app.bsky.actor.getProfiles':
			return card('friends', { friends: Array.isArray(params.actors) ? params.actors : [] });
		case 'tools:tools.atmo.api.getGithubContributors':
			return card('githubContributors', {
				owner: str(params.owner),
				repo: str(params.repo),
				layout: binding.view === 'cinema' ? 'cinema' : 'grid'
			});
		case 'tools:tools.atmo.api.getListenbrainzRecentListens':
			return card('listenbrainzRecentListens', { username: str(params.user) });
		case 'tools:tools.atmo.api.getRssFeed':
			return card('rssFeed', {
				href: str(params.url),
				itemCount: generated.maxItems ?? params.limit,
				showDescription: binding.view !== 'compact',
				title: fallback.title === 'RSS feed' ? undefined : str(fallback.title)
			});
	}
	return generic;
}

function view(node: AnyNode): Mapped {
	const source = sourceOf(node);
	const params = obj(source.params);
	const href = str(obj(node.fallback).uri);
	if (at(source, TOOLS) && source.method === 'tools.atmo.api.getGithubProfile') {
		return card('githubProfile', { user: str(params.user), href });
	}
	if (at(source, TOOLS) && source.method === 'tools.atmo.api.getListenbrainzNowPlaying') {
		return card('listenbrainzNowPlaying', { username: str(params.user), href });
	}
	if (at(source, BSKY) && source.method === 'app.bsky.actor.getProfile') {
		if (isOwner(params.actor)) return card('pinnedPost');
		const actor = str(params.actor);
		if (actor?.startsWith('did:')) return card('pinnedPost', { did: actor });
	}
	return fallbackOf(node);
}

/** The three Margin lists that the migration writes for one legacy card. */
function margin(node: AnyNode): Mapped {
	const kinds = (node.children ?? []).map((child) => String(sourceOf(child).collection));
	if (
		!kinds.length ||
		!kinds.every((kind) => /^at\.margin\.(bookmark|annotation|highlight)$/.test(kind))
	)
		return null;
	return card('margin', {
		showBookmarks: kinds.includes('at.margin.bookmark'),
		showAnnotations: kinds.includes('at.margin.annotation'),
		showHighlights: kinds.includes('at.margin.highlight')
	});
}

function content(node: AnyNode, ctx: ItemContext): Mapped {
	const value = obj(node.content);
	const presentation = typeOf(node.presentation);
	if (node.generatedChildren) return list(node);
	const snapshot = eventSnapshot(node as unknown as PageNode);
	if (snapshot) {
		const task = ctx.todo.find(
			(t) => t.kind === 'uploadImage' && t.node === node.id && t.field === coverField
		);
		return card('event', {
			...snapshot,
			pendingCover: task?.kind === 'uploadImage' ? task.url : undefined
		});
	}
	// An image whose blob is still to be uploaded again: the node holds a placeholder until then.
	const whole = pendingBlob(ctx, node.id, 'content');
	if (whole) return card('image', { image: whole.blob, alt: whole.task.alt ?? '', href: '' });
	switch (typeOf(value)) {
		case `${CONTENT}text`: {
			const text = str(value.text) ?? '';
			if (presentation === `${PRESENTATION}heading`) {
				// The heading card's own default is `center`.
				return card('section', textData(node, HEADING_SIZES));
			}
			if (presentation === `${PRESENTATION}button`) return card('button', { text });
			if (presentation === `${PRESENTATION}effect`) {
				const scale = obj(node.presentation).scale;
				return card('fluid-text', {
					text,
					fontSize: typeof scale === 'number' ? scale / 100 : undefined
				});
			}
			// A fixed status emoji (the migration writes it as large centred text).
			if (value.format === 'plain' && obj(node.style).textSize === '5xl' && EMOJI.test(text)) {
				return card('statusphere', { mode: 'emoji', emoji: text });
			}
			return card('text', textData(node, TEXT_SIZES));
		}
		case `${CONTENT}link`:
			return link(node, ctx);
		case `${CONTENT}image`: {
			const drawing = ctx.todo.find(
				(task) => task.kind === 'uploadDrawing' && task.node === node.id
			) as Extract<Todo, { kind: 'uploadDrawing' }> | undefined;
			const invert = obj(node.presentation).invertInDark === true;
			const blob = obj(value.image);
			if (drawing) {
				return {
					cardType: 'draw',
					kind: 'draw',
					body: {
						kind: 'image',
						src: `data:image/svg+xml,${encodeURIComponent(drawing.svg)}`,
						alt: str(value.alt) ?? '',
						invertInDark: invert
					}
				};
			}
			if (invert || blob.mimeType === 'image/svg+xml') {
				// The image CDN serves no SVG; the view builder points this at the PDS. Like any image
				// card without a link, it opens full screen.
				return {
					cardType: invert ? 'draw' : 'image',
					kind: invert ? 'draw' : 'image',
					body: {
						kind: 'image',
						src: str(obj(blob.ref).$link) ?? '',
						alt: str(value.alt) ?? '',
						invertInDark: invert,
						zoom: !invert
					}
				};
			}
			return card('image', { image: value.image, alt: str(value.alt) ?? '', href: '' });
		}
		case `${CONTENT}embed`:
			return embed(value);
		case `${CONTENT}location`: {
			const task = ctx.todo.find(
				(t) => t.kind === 'uploadImage' && t.node === node.id && t.field === snapshotField
			);
			return card('mapLocation', {
				mapSnapshot: snapshotOf(node.style, task?.kind === 'uploadImage' ? task.url : undefined),
				lat: value.latitude,
				lon: value.longitude,
				zoom: value.zoom,
				name: str(value.name),
				linkToGoogleMaps: value.openInMaps === true || undefined
			});
		}
		case `${CONTENT}recordRef`:
			return recordRef(node, ctx);
		case `${CONTENT}view`:
			return view(node);
		case `${CONTENT}tile`: {
			// Old migration placeholders still use their original local cards.
			if (value.uri === TILES.dino) return card('dino-game');
			if (value.uri === TILES.tetris) return card('tetris');
			const pointer = tilePointer(value);
			if (!pointer) return fallbackOf(node);
			const title = str(obj(node.fallback).title)?.slice(0, 100) || 'WebTile';
			return { kind: 'webtile', cardType: 'webtile', body: { kind: 'webtile', pointer, title } };
		}
		case `${CARD}clock`:
			return card('clock', { timezone: str(value.timezone) });
		case `${CARD}countdown`:
			return card('countdown', { targetDate: str(value.target) });
		case `${CARD}video`:
			return card('video', { video: value.video, aspectRatio: value.aspectRatio });
		case `${CARD}collections`:
			return card('atprotocollections');
	}
	if (Array.isArray(node.children)) {
		const group = node as unknown as PageNode;
		if (isSocialGroup(group))
			return {
				kind: 'group',
				cardType: 'bigsocial',
				body: {
					kind: 'social',
					group: readSocial(group, (id) => {
						const task = ctx.todo.find(
							(t) => t.kind === 'uploadImage' && t.node === id && t.field === 'content.icon'
						);
						return task?.kind === 'uploadImage' ? task.url : undefined;
					})
				}
			};
		const known = margin(node);
		if (known) return known;
		// A plain group inside a grid cell: its links as a list.
		return {
			kind: 'group',
			body: {
				kind: 'list',
				entries: node.children
					.filter((child) => typeOf(child.content) === `${CONTENT}link`)
					.map((child) => ({
						kind: 'link' as const,
						href: String(obj(child.content).uri),
						title: str(obj(child.content).title) ?? hostname(String(obj(child.content).uri))
					}))
			}
		};
	}
	// Unknown content: the stored fallback, else nothing.
	return fallbackOf(node);
}

interface Cell {
	x?: number;
	y?: number;
	width?: number;
	height?: number;
}

/** True when the node has a cell with a position in both arrangements. */
export function isPlaced(node: AnyNode): boolean {
	const placement = obj(node.placement);
	const full = (cell: Cell | undefined) =>
		!!cell && Number.isInteger(cell.x) && Number.isInteger(cell.y);
	return (
		typeOf(placement) === 'page.atmo.placement#gridCell' &&
		full(placement.default as Cell) &&
		full((placement.wide ?? placement.default) as Cell)
	);
}

/** Exact placed cells, also used to select the visible part of a static miniature. */
export function readPlacement(node: AnyNode) {
	const placement = obj(node.placement);
	const narrow = obj(placement.default) as Cell;
	const wide = obj(placement.wide ?? placement.default) as Cell;
	const position = {
		x: wide.x ?? 0,
		y: wide.y ?? 0,
		w: wide.width ?? 2,
		h: wide.height ?? 2,
		mobileX: narrow.x ?? 0,
		mobileY: narrow.y ?? 0,
		mobileW: narrow.width ?? 4,
		mobileH: narrow.height ?? 4
	};
	const span: Leaf['span'] = {
		narrow: [narrow.width ?? 1, narrow.height ?? 1],
		wide: [wide.width ?? narrow.width ?? 1, wide.height ?? narrow.height ?? 1]
	};
	return { position, span };
}

/** A node as a leaf the renderer can draw, or null when there is nothing to show. */
export function toLeaf(node: AnyNode, ctx: ItemContext): Leaf | null {
	return readNode(node, ctx)?.leaf ?? null;
}

/**
 * A node as a leaf, plus the card kind it was read as (`kinds.ts`): what the editor edits it as.
 * Null when there is nothing to show.
 */
export function readNode(node: AnyNode, ctx: ItemContext): { leaf: Leaf; kind: string } | null {
	const mapped = content(node, ctx);
	if (!mapped) return null;
	const style = obj(node.style);
	const { position, span } = readPlacement(node);

	// Card colour: the stored role, else a palette colour, else the card type's own default.
	const own = nodeColor(style.color);
	const surface = str(style.surface);
	let color = 'color' in mapped ? mapped.color : undefined;
	if (own.name) color = own.name;
	else if (own.style) color = 'custom';
	else if (surface === 'base' || surface === 'transparent' || surface === 'accent') color = surface;

	const data: Data = 'cardData' in mapped ? mapped.cardData : {};
	if (style.imageFrame && (mapped.cardType === 'image' || mapped.cardType === 'link')) {
		data.imageFrame = readFrame(style);
	}
	// Only a look this build draws reaches the view; anything else is Auto.
	const social = 'body' in mapped && mapped.body.kind === 'social' ? mapped.body.group : undefined;
	const key = social ? SOCIAL_PRESET : mapped.cardType;
	// Fallback and record links are not ordinary Link cards.
	const look =
		(ctx.lookThemes || key === 'mapLocation') &&
		key &&
		mapped.kind !== 'fallback' &&
		mapped.kind !== 'recordLink' &&
		explicitLook(style) === undefined
			? inheritedLook(key, ctx.lookThemes ?? {}, data.href, style)
			: readLook(key, style);
	if (
		look === 'editorial' &&
		mapped.cardType === 'link' &&
		articleStyle(node as unknown as PageNode)
	)
		data.article = true;
	if (look !== AUTO) {
		data.look = look;
		if (social) social.look = look;
		else if (mapped.cardType === 'bigsocial' && look === 'clear') color = 'transparent';
	}
	const item: Item = {
		id: node.id,
		...position,
		cardType: mapped.cardType ?? 'atmo',
		cardData: { ...data, label: str(data.label) ?? str(node.label) },
		color
	};
	for (const key of Object.keys(item.cardData)) {
		if (item.cardData[key] === undefined) delete item.cardData[key];
	}
	const side = splitSide(style);
	const leaf: Leaf = {
		...(side && { splitSide: side }),
		type: 'leaf',
		id: node.id,
		item,
		body: 'body' in mapped ? mapped.body : { kind: 'card' },
		span,
		style: own.style,
		width: style.width === 'narrow' || style.width === 'full' ? style.width : undefined
	};
	if (obj(style.section).hidden === true) leaf.hidden = true;
	// Keep the record's small static fallback separate from player settings.
	// An owner sharing a stored view no longer has the original node.
	if (!leaf.hidden && playerProvider(item)) {
		const fallback = obj(node.fallback);
		const title =
			playerTitle(item.cardData.label) || playerTitle(data.title)
				? undefined
				: playerTitle(obj(node.content).title) || playerTitle(fallback.title);
		const image = blobRef(blobOf(fallback.image));
		if (title || image) leaf.media = { ...(title && { title }), ...(image && { image }) };
	}
	return { leaf, kind: mapped.kind ?? item.cardType };
}
