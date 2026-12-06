/**
 * Renders one page of a `page.atmo` site. Everything it knows about the format is in this file:
 * sections, layouts, placements, core content, presentations, sources, fallbacks, the theme.
 */
import { h, safeHref } from './dom.ts';
import { parseAtUri, type Entry, type Repo } from './data.ts';
import { markdown } from './markdown.ts';

export interface Context {
	repo: Repo;
	site: any;
	siteUri: string;
	page: Entry;
	/** Route parameters of an item page, for example `{ rkey: '3k…' }`. */
	params: Record<string, string>;
	/** All pages of the site. Lazy: a single page without navigation never needs the listing. */
	pages: () => Promise<Entry[]>;
	/** Name, description and icon: the site's own, else the owner's Bluesky profile. */
	identity: () => Promise<{ name: string; description: string; icon?: string }>;
	/** Set by an item page that shows a document published elsewhere. */
	canonical?: string;
}

const hasParam = (path?: string) => !!path && path.includes('/:');
const blobCid = (image: any): string | undefined => image?.image?.ref?.$link ?? image?.ref?.$link;
const imageUrl = (ctx: Context, image: any, did = ctx.repo.did) =>
	blobCid(image) ? ctx.repo.blobUrl(did, blobCid(image)!) : undefined;

/** A stored URI as something to navigate to: page records become local routes. */
async function href(ctx: Context, uri: unknown): Promise<string> {
	if (typeof uri === 'string' && uri.startsWith('at://') && uri.includes('/page.atmo.page/')) {
		const page = (await ctx.pages()).find((entry) => entry.uri === uri);
		const path = uri === ctx.site.home ? '/' : page?.value.path;
		return path && !hasParam(path) ? `#${path}` : '#';
	}
	return safeHref(uri);
}

// --- Theme -----------------------------------------------------------------------------------

const RADIUS: Record<string, string> = {
	none: '0',
	sm: '6px',
	md: '10px',
	lg: '16px',
	xl: '24px',
	full: '999px'
};
const FONT: Record<string, string> = {
	sans: 'ui-sans-serif, system-ui, sans-serif',
	serif: 'ui-serif, Georgia, serif',
	mono: 'ui-monospace, monospace',
	rounded: 'ui-rounded, "Nunito", system-ui, sans-serif'
};
const rgb = (color: any, fallback: string) =>
	color && [color.r, color.g, color.b].every(Number.isInteger)
		? `rgb(${color.r} ${color.g} ${color.b})`
		: fallback;

/** Stored values are the theme. A page overrides the site field by field; unknowns use defaults. */
export function applyTheme(root: HTMLElement, site: any, page: any): void {
	const theme = { ...site.theme, ...page.theme };
	const set = (name: string, value: string) => root.style.setProperty(name, value);
	set('--accent', rgb(theme.accent, 'rgb(246 51 154)'));
	set('--base', rgb(theme.base, 'rgb(121 113 107)'));
	set('--card-radius', RADIUS[theme.cardRadius] ?? RADIUS.lg);
	set('--button-radius', RADIUS[theme.buttonRadius] ?? RADIUS.lg);
	set('--body-font', FONT[theme.bodyFont?.generic] ?? FONT.sans);
	set('--heading-font', FONT[theme.headingFont?.generic] ?? FONT.sans);
	set('--gap', { compact: '8px', spacious: '20px' }[theme.density as string] ?? '14px');
	root.dataset.scheme = ['light', 'dark'].includes(theme.scheme) ? theme.scheme : 'auto';
	root.dataset.surface = ['bordered', 'elevated'].includes(theme.surface) ? theme.surface : 'flat';
}

// --- Records ---------------------------------------------------------------------------------

/** The document's own URL: its publication's `url` plus its `path`. */
async function documentUrl(ctx: Context, value: any): Promise<string | undefined> {
	if (typeof value.site !== 'string') return undefined;
	if (/^https?:/.test(value.site)) return value.site + (value.path ?? '');
	const publication = await ctx.repo.getRecord(value.site);
	return publication?.url ? publication.url.replace(/\/$/, '') + (value.path ?? '') : undefined;
}

/** Where a list item links: the binding's `itemPage` with the record key, else nowhere. */
async function itemRoute(ctx: Context, itemPage: unknown): Promise<string | undefined> {
	if (typeof itemPage !== 'string') return undefined;
	const page = (await ctx.pages()).find((entry) => entry.uri === itemPage);
	return hasParam(page?.value.path) ? page!.value.path : undefined;
}

/** The one built-in item rendering: a `site.standard.document` with Markdown or plain text. */
async function renderDocument(ctx: Context, value: any): Promise<HTMLElement> {
	const own = await documentUrl(ctx, value);
	if (value.site !== ctx.site.publication) ctx.canonical = own;
	const content = value.content;
	const body =
		content?.$type === 'at.markpub.markdown' && typeof content.text?.markdown === 'string'
			? markdown(content.text.markdown)
			: typeof value.textContent === 'string'
				? h(
						'div',
						{ class: 'prose' },
						...value.textContent.split(/\n+/).map((p: string) => h('p', {}, p))
					)
				: // A content format this reader cannot show: link to where the document lives.
					h(
						'p',
						{},
						'This post is written in a format this reader cannot show. ',
						h('a', { href: safeHref(own) }, 'Read it at its source'),
						'.'
					);
	return h(
		'article',
		{},
		h('a', { class: 'back', href: '#/' }, '← Home'),
		h('h1', {}, value.title ?? 'Untitled'),
		value.publishedAt
			? h('time', {}, new Date(value.publishedAt).toLocaleDateString('en', { dateStyle: 'long' }))
			: null,
		body
	);
}

/** One record shown inline. Collections without a renderer return null and use the fallback. */
async function renderRecord(
	ctx: Context,
	uri: string,
	value: any,
	full = false,
	itemPage?: unknown
): Promise<HTMLElement | null> {
	const { did, collection, rkey } = parseAtUri(uri);
	if (collection === 'site.standard.document') {
		if (full) return renderDocument(ctx, value);
		const route = await itemRoute(ctx, itemPage);
		const target = route
			? `#${route.replace(/:[A-Za-z0-9]+/, rkey)}`
			: safeHref(await documentUrl(ctx, value));
		return h(
			'a',
			{ class: 'item', href: target },
			h('strong', {}, value.title ?? 'Untitled'),
			value.publishedAt
				? h(
						'time',
						{},
						new Date(value.publishedAt).toLocaleDateString('en', { dateStyle: 'medium' })
					)
				: null,
			value.description ? h('span', {}, value.description) : null
		);
	}
	if (collection === 'app.bsky.feed.post') return post(did, rkey, value);
	if (collection === 'xyz.statusphere.status' && typeof value.status === 'string') {
		return h('p', { class: 'status' }, value.status);
	}
	return null;
}

const date = (value: unknown) =>
	typeof value === 'string' && !Number.isNaN(Date.parse(value))
		? h('time', {}, new Date(value).toLocaleDateString('en', { dateStyle: 'medium' }))
		: null;

function post(did: string, rkey: string, value: any, author?: any, images: string[] = []) {
	return h(
		'a',
		{ class: 'post', href: `https://bsky.app/profile/${did}/post/${rkey}` },
		author ? h('strong', {}, author.displayName || author.handle) : null,
		h('p', {}, value?.text ?? ''),
		...images.slice(0, 4).map((src) => h('img', { class: 'cover', src, alt: '', loading: 'lazy' })),
		date(value?.createdAt)
	);
}

/** One item of a `#query` result, by its shape. Unknown shapes: a link if it has one. */
function renderItem(item: any, view?: string): HTMLElement | null {
	const postView = item?.post ?? (item?.$type === 'app.bsky.feed.defs#postView' ? item : undefined);
	if (postView?.uri && postView.record) {
		const { did, rkey } = parseAtUri(postView.uri);
		const images = (postView.embed?.images ?? postView.embed?.media?.images ?? []).map(
			(image: any) => image.thumb
		);
		if (view === 'media' && !images.length) return null;
		return post(did, rkey, postView.record, postView.author, images);
	}
	if (typeof item?.did === 'string' && typeof item.handle === 'string') {
		return h(
			'a',
			{ class: 'item row', href: `https://bsky.app/profile/${item.did}` },
			item.avatar ? h('img', { class: 'favicon', src: item.avatar, alt: '' }) : null,
			h('strong', {}, item.displayName || item.handle)
		);
	}
	const target = safeHref(item?.url ?? item?.link);
	const title = item?.title ?? item?.name ?? item?.login;
	if (target !== '#' && typeof title === 'string') {
		return h(
			'a',
			{ class: 'item', href: target },
			h('strong', {}, title),
			date(item.publishedAt ?? item.date),
			view !== 'compact' && typeof item.summary === 'string' ? h('span', {}, item.summary) : null
		);
	}
	return null;
}

/** Context values in query parameters are replaced as a whole before the call. */
function resolveParams(ctx: Context, params: any): URLSearchParams {
	const search = new URLSearchParams();
	for (const [key, raw] of Object.entries(params ?? {})) {
		const value = (raw as any)?.$type === 'page.atmo.source#ownerDid' ? ctx.repo.did : raw;
		for (const entry of Array.isArray(value) ? value : [value]) {
			if (['string', 'number', 'boolean'].includes(typeof entry)) search.append(key, String(entry));
		}
	}
	return search;
}

/** A public XRPC query against a fixed origin. Other targets are not resolved by this reader. */
async function runQuery(ctx: Context, source: any): Promise<any | undefined> {
	if (source.target?.$type !== 'page.atmo.source#endpoint') return undefined;
	const origin = String(source.target.uri).replace(/\/$/, '');
	if (!/^https:/.test(origin)) return undefined;
	try {
		const response = await fetch(
			`${origin}/xrpc/${source.method}?${resolveParams(ctx, source.params)}`
		);
		return response.ok ? await response.json() : undefined;
	} catch {
		return undefined;
	}
}

const at = (value: any, path: string) =>
	path.split('.').reduce((node, key) => (node == null ? undefined : node[key]), value);

/** `inputs` + `generatedChildren`: runtime children of a list. */
async function generatedChildren(ctx: Context, node: any): Promise<HTMLElement[]> {
	const generated = node.generatedChildren;
	const input = node.inputs?.find((entry: any) => entry.name === generated?.input);
	const binding = generated?.binding;
	if (!input || !binding) return [];
	const max = generated.maxItems ?? input.source.limit ?? 50;
	const out: HTMLElement[] = [];

	if (
		binding.$type === 'page.atmo.binding#items' &&
		input.source.$type === 'page.atmo.source#query'
	) {
		const result = await runQuery(ctx, input.source);
		if (!result) return [];
		const list = at(result, binding.path);
		for (const item of Array.isArray(list) ? list : []) {
			if (out.length >= max) break;
			const element = renderItem(item, binding.view);
			if (element) out.push(element);
		}
		return out.length ? out : [h('p', { class: 'muted' }, 'Nothing here yet.')];
	}

	if (input.source.$type !== 'page.atmo.source#repoRecords') return [];
	if (
		binding.$type !== 'page.atmo.binding#documents' &&
		binding.$type !== 'page.atmo.binding#records'
	)
		return [];
	let records = await ctx.repo.listRecords(
		input.source.repo ?? ctx.repo.did,
		input.source.collection
	);
	if (binding.$type === 'page.atmo.binding#documents') {
		const publication = binding.publication;
		records = records
			.filter((record) => !publication || record.value.site === publication)
			.sort((a, b) => String(b.value.publishedAt).localeCompare(String(a.value.publishedAt)));
	}
	for (const record of records.slice(0, max)) {
		const element =
			(await renderRecord(ctx, record.uri, record.value, false, binding.itemPage)) ??
			// No renderer for the collection: a plain record link.
			h(
				'a',
				{ class: 'item', href: `https://pdsls.dev/${record.uri}` },
				parseAtUri(record.uri).collection
			);
		out.push(element);
	}
	return out.length ? out : [h('p', { class: 'muted' }, 'Nothing here yet.')];
}

// --- atmo.page cards -------------------------------------------------------------------------

function validZone(zone: unknown): string | undefined {
	try {
		return typeof zone === 'string'
			? (new Intl.DateTimeFormat('en', { timeZone: zone }), zone)
			: undefined;
	} catch {
		return undefined;
	}
}

function clock(content: any): HTMLElement {
	const zone = validZone(content.timezone);
	const element = h('div', { class: 'clock' });
	const tick = () => {
		// Stops once the element has been shown and is gone again.
		if (element.dataset.shown !== undefined && !element.isConnected) return;
		if (element.isConnected) element.dataset.shown = '';
		element.textContent = new Date().toLocaleTimeString('en-GB', {
			timeZone: zone,
			hour: '2-digit',
			minute: '2-digit'
		});
		setTimeout(tick, 1000);
	};
	tick();
	const label = zone?.split('/').pop()?.replace(/_/g, ' ');
	return h(
		'div',
		{ class: 'widget' },
		element,
		label ? h('span', { class: 'muted' }, label) : null
	);
}

function countdown(content: any): HTMLElement | null {
	const target = Date.parse(content.target);
	if (Number.isNaN(target)) return null;
	const element = h('div', { class: 'clock' });
	const tick = () => {
		// Stops once the element has been shown and is gone again.
		if (element.dataset.shown !== undefined && !element.isConnected) return;
		if (element.isConnected) element.dataset.shown = '';
		let left = Math.abs(target - Date.now()) / 1000;
		const days = Math.floor(left / 86400);
		left -= days * 86400;
		const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');
		element.textContent = `${days}d ${pad(left / 3600)}:${pad((left % 3600) / 60)}:${pad(left % 60)}`;
		setTimeout(tick, 1000);
	};
	tick();
	return h(
		'div',
		{ class: 'widget' },
		element,
		h('span', { class: 'muted' }, target > Date.now() ? 'to go' : 'ago')
	);
}

// --- Content ---------------------------------------------------------------------------------

/** Embeds are built here from the stored page URL; providers not on this list become links. */
/** A third-party frame: sandboxed, no referrer, nothing beyond what the provider's player needs. */
const iframe = (attributes: Record<string, string | undefined>) =>
	h('iframe', {
		loading: 'lazy',
		referrerpolicy: 'no-referrer',
		sandbox: 'allow-scripts allow-same-origin allow-popups allow-presentation',
		...attributes
	});

/** A stored URI as a URL, or undefined when it does not parse. */
function parseUrl(uri: unknown): URL | undefined {
	try {
		return typeof uri === 'string' ? new URL(uri) : undefined;
	} catch {
		return undefined;
	}
}

function embedFrame(uri: string): HTMLElement | undefined {
	const url = parseUrl(uri);
	if (!url || url.protocol !== 'https:') return undefined;
	const frame = (src: string) => iframe({ src, allowfullscreen: '', title: 'Embedded content' });
	if (/(^|\.)youtube\.com$/.test(url.hostname) && url.searchParams.get('v')) {
		return frame(
			`https://www.youtube-nocookie.com/embed/${encodeURIComponent(url.searchParams.get('v')!)}`
		);
	}
	if (url.hostname === 'open.spotify.com')
		return frame(`https://open.spotify.com/embed${url.pathname}`);
	const giphy =
		url.hostname === 'giphy.com' && /^\/gifs\/(?:.*-)?([A-Za-z0-9]+)$/.exec(url.pathname)?.[1];
	if (giphy)
		return h('img', {
			src: `https://media.giphy.com/media/${giphy}/giphy.gif`,
			alt: '',
			loading: 'lazy'
		});
}

function linkCard(
	target: string,
	title: string,
	description?: string,
	image?: string,
	icon?: string
): HTMLElement {
	return h(
		'a',
		{ class: 'link', href: target },
		image ? h('img', { class: 'cover', src: image, alt: '', loading: 'lazy' }) : null,
		h(
			'span',
			{ class: 'row' },
			icon ? h('img', { class: 'favicon', src: icon, alt: '' }) : null,
			h('strong', {}, title)
		),
		description ? h('span', { class: 'muted' }, description) : null
	);
}

async function renderProfile(ctx: Context): Promise<HTMLElement> {
	const { name, description, icon } = await ctx.identity();
	return h(
		'header',
		{ class: 'profile' },
		icon ? h('img', { class: 'avatar', src: icon, alt: '' }) : null,
		h('h1', {}, name),
		description ? markdown(description) : null
	);
}

/** Core content. Returns null for a type this reader does not know. */
async function renderContent(ctx: Context, node: any): Promise<HTMLElement | null> {
	const content = node.content;
	const presentation = node.presentation?.$type;
	switch (content?.$type) {
		case 'page.atmo.content#profile':
			return renderProfile(ctx);
		case 'page.atmo.content#text': {
			if (presentation === 'page.atmo.presentation#heading') return h('h2', {}, content.text);
			if (presentation === 'page.atmo.presentation#button')
				return h('span', { class: 'button' }, content.text);
			if (presentation === 'page.atmo.presentation#effect')
				return h('p', { class: 'fluid' }, content.text);
			return content.format === 'markdown'
				? markdown(content.text)
				: h('p', { class: 'plain' }, content.text);
		}
		case 'page.atmo.content#link': {
			const target = await href(ctx, content.uri);
			const title = content.title ?? String(content.uri).replace(/^https?:\/\//, '');
			const image = imageUrl(ctx, content.image);
			if (presentation === 'page.atmo.presentation#button')
				return h('a', { class: 'button', href: target }, title);
			if (presentation === 'page.atmo.presentation#icon') {
				const platform = node.presentation.platform ?? title;
				return h(
					'a',
					{ class: 'icon', href: target, title, 'aria-label': title },
					platform.slice(0, 2)
				);
			}
			if (presentation === 'page.atmo.presentation#image' && image) {
				return h(
					'a',
					{ class: 'image', href: target },
					h('img', { src: image, alt: content.image.alt ?? title })
				);
			}
			return linkCard(target, title, content.description, image, imageUrl(ctx, content.icon));
		}
		case 'page.atmo.content#image':
			return h('img', {
				class: 'image',
				src: imageUrl(ctx, content),
				alt: content.alt ?? '',
				loading: 'lazy',
				'data-invert':
					presentation === 'page.atmo.presentation#image' && node.presentation.invertInDark
						? ''
						: undefined
			});
		case 'page.atmo.card#clock':
			return clock(content);
		case 'page.atmo.card#countdown':
			return countdown(content);
		case 'page.atmo.card#video': {
			const src = blobCid(content.video) && ctx.repo.blobUrl(ctx.repo.did, blobCid(content.video)!);
			return src
				? h('video', {
						class: 'image',
						src,
						muted: '',
						loop: '',
						autoplay: '',
						playsinline: '',
						'aria-label': content.alt
					})
				: null;
		}
		// `#tile`, `#view` and `card#collections`: this reader runs no tiles and does not call the
		// tools.atmo service, so it shows the fallback.
		case 'page.atmo.content#embed':
			return (
				embedFrame(content.uri) ??
				linkCard(
					safeHref(content.uri),
					content.title ?? parseUrl(content.uri)?.hostname ?? String(content.uri)
				)
			);
		case 'page.atmo.content#location': {
			const [lat, lon] = [Number(content.latitude), Number(content.longitude)];
			if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
			const zoom = int(content.zoom, 0, 22) ?? 12;
			const span = 360 / 2 ** zoom;
			const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
			const box = [
				clamp(lon - span, 180),
				clamp(lat - span / 2, 85),
				clamp(lon + span, 180),
				clamp(lat + span / 2, 85)
			].join(',');
			return iframe({
				class: 'map',
				title: content.name ?? 'Map',
				src: `https://www.openstreetmap.org/export/embed.html?bbox=${box}&marker=${lat},${lon}`
			});
		}
		case 'page.atmo.content#recordRef': {
			// Either a stored URI, or the record named by the route of an item page.
			let uri: string | undefined = content.uri;
			const route = content.context;
			if (route?.$type === 'page.atmo.source#latestRecord') {
				const records = await ctx.repo.listRecords(route.repo ?? ctx.repo.did, route.collection);
				const newest = [...records].sort((a, b) => (a.uri < b.uri ? 1 : -1))[0];
				return newest ? renderRecord(ctx, newest.uri, newest.value) : null;
			}
			if (route?.$type === 'page.atmo.source#routeRecord') {
				const rkey = ctx.params[route.param ?? 'rkey'];
				uri = rkey && `at://${route.repo ?? ctx.repo.did}/${route.collection}/${rkey}`;
			}
			const value = uri?.startsWith('at://did:') ? await ctx.repo.getRecord(uri) : undefined;
			const filter = route?.filter;
			const passes =
				!filter ||
				(filter.$type === 'page.atmo.source#documentFilter' && value?.site === filter.publication);
			if (route)
				return value && passes
					? renderRecord(ctx, uri!, value, true)
					: h('p', { class: 'muted' }, 'Not found.');
			return value ? renderRecord(ctx, uri!, value) : null;
		}
	}
	return null;
}

// --- Nodes -----------------------------------------------------------------------------------

/** An integer within bounds, or undefined. Records are not validated before rendering, so every
 * number that reaches CSS goes through here. */
function int(value: unknown, min: number, max: number): number | undefined {
	return Number.isInteger(value) && (value as number) >= min && (value as number) <= max
		? (value as number)
		: undefined;
}

/** Bounds of `page.atmo.placement#cell` and `page.atmo.layout#gridMode`. */
const span = (cell: any) => {
	if (!cell || typeof cell !== 'object') return undefined;
	const x = int(cell.x, 0, 47);
	const y = int(cell.y, 0, 10000);
	const width = int(cell.width, 1, 48) ?? 1;
	const height = int(cell.height, 1, 1000) ?? 1;
	return `${x === undefined ? 'auto' : x + 1} / span ${width}; ${y === undefined ? 'auto' : y + 1} / span ${height}`;
};

/** DOM ids from records are prefixed so they cannot clobber globals or the reader's own ids. */
const domId = (id: unknown) =>
	typeof id === 'string' ? `node-${id.replace(/[^A-Za-z0-9_-]/g, '_')}` : undefined;

function decorate(element: HTMLElement, node: any): HTMLElement {
	const id = domId(node.id);
	if (id) element.id = id;
	const style = node.style ?? {};
	element.dataset.surface = ['base', 'accent', 'transparent'].includes(style.surface)
		? style.surface
		: 'default';
	if (style.color) element.style.setProperty('--accent', rgb(style.color, 'var(--accent)'));
	if (Number.isInteger(style.rotation)) element.style.rotate = `${style.rotation}deg`;
	if (['narrow', 'full'].includes(style.width)) element.dataset.width = style.width;
	if (['center', 'end'].includes(style.align)) element.style.textAlign = style.align;
	if (['center', 'bottom'].includes(style.verticalAlign))
		element.dataset.valign = style.verticalAlign;
	if (typeof style.textSize === 'string') element.dataset.size = style.textSize;
	// Unknown placements are ignored: the parent then places the node in array order.
	if (node.placement?.$type === 'page.atmo.placement#gridCell') {
		const [column, row] = (span(node.placement.default) ?? 'auto; auto').split('; ');
		const [wideColumn, wideRow] = (span(node.placement.wide) ?? `${column}; ${row}`).split('; ');
		element.style.cssText += `--c:${column};--r:${row};--cw:${wideColumn};--rw:${wideRow};`;
	}
	return element;
}

/** The stored fallback as a plain link or text card. */
function renderFallback(ctx: Context, fallback: any): HTMLElement | null {
	if (!fallback || typeof fallback.title !== 'string') return null;
	const { title, uri, description, image } = fallback;
	const body = uri
		? linkCard(safeHref(uri), title, description, imageUrl(ctx, image))
		: h(
				'div',
				{ class: 'link' },
				h('strong', {}, title),
				description ? h('span', { class: 'muted' }, description) : null
			);
	body.dataset.fallback = '';
	return body;
}

/** One node. A node that fails to render shows its fallback, so one bad node never takes down the
 * page. */
export async function renderNode(
	ctx: Context,
	node: any,
	top = false
): Promise<HTMLElement | null> {
	try {
		return await renderNodeUnsafe(ctx, node, top);
	} catch (error) {
		console.warn('node failed to render', node?.id, error);
		const body = renderFallback(ctx, node?.fallback);
		return body ? h(top ? 'section' : 'div', { class: 'node leaf' }, body) : null;
	}
}

async function renderNodeUnsafe(
	ctx: Context,
	node: any,
	top: boolean
): Promise<HTMLElement | null> {
	if (!node || typeof node !== 'object') return null;
	let body = await renderContent(ctx, node);
	// Unknown content: the stored fallback as a plain link or text card, else nothing.
	if (!body && node.content) body = renderFallback(ctx, node.fallback);
	const isContainer =
		node.kind === 'container' || (node.kind !== 'leaf' && Array.isArray(node.children));
	if (!isContainer) {
		if (!body) return null;
		const leaf = h(
			top ? 'section' : 'div',
			{ class: 'node leaf' },
			body,
			node.label ? h('span', { class: 'label' }, node.label) : null
		);
		if (node.content?.$type === 'page.atmo.content#profile')
			leaf.dataset.profile = node.presentation?.position === 'side' ? 'side' : 'top';
		return decorate(leaf, node);
	}

	// A container: its own content (if any), then stored children, then generated ones.
	const children: HTMLElement[] = [];
	for (const child of node.children ?? []) {
		const element = await renderNode(ctx, child);
		if (element) children.push(element);
	}
	children.push(...(await generatedChildren(ctx, node)));
	const layout = node.layout ?? {};
	let inner: HTMLElement;
	if (layout.$type === 'page.atmo.layout#grid') {
		const columns = int(layout.default?.columns, 1, 48) ?? 4;
		inner = h(
			'div',
			{ class: 'grid', 'data-rows': layout.rows === 'square' ? 'square' : 'auto' },
			...children
		);
		inner.style.cssText = `--cols:${columns};--cols-wide:${int(layout.wide?.columns, 1, 48) ?? columns}`;
		inner = h('div', { class: 'grid-wrap' }, inner);
	} else {
		// `#flow`, and the default for any layout this reader does not know.
		const horizontal =
			layout.$type === 'page.atmo.layout#flow' && layout.direction === 'horizontal';
		inner = h('div', { class: horizontal ? 'flow horizontal' : 'flow' }, ...children);
		if (horizontal && layout.wrap) inner.style.flexWrap = 'wrap';
		if (['start', 'center', 'end'].includes(layout.align))
			inner.style.justifyContent = inner.style.alignItems = layout.align;
	}
	const container = h(
		top ? 'section' : 'div',
		{ class: 'node container' },
		node.label ? h('h3', { class: 'heading' }, node.label) : null,
		body,
		inner
	);
	return decorate(container, node);
}

/** The header is shown if and only if the site has navigation items. */
export async function renderNavigation(ctx: Context): Promise<HTMLElement | null> {
	const items = ctx.site.navigation ?? [];
	if (!items.length) return null;
	const { name, icon } = await ctx.identity();
	const links: HTMLElement[] = [];
	for (const item of items) {
		const target = await href(ctx, item.uri);
		const current = target === `#${ctx.page.uri === ctx.site.home ? '/' : ctx.page.value.path}`;
		links.push(h('a', { href: target, 'aria-current': current ? 'page' : undefined }, item.label));
	}
	return h(
		'nav',
		{},
		h('a', { class: 'brand', href: '#/' }, icon ? h('img', { src: icon, alt: '' }) : null, name),
		h('span', { class: 'links' }, ...links)
	);
}

export async function renderPage(ctx: Context): Promise<HTMLElement> {
	const main = h('main', {});
	for (const section of ctx.page.value.sections ?? []) {
		const element = await renderNode(ctx, section, true);
		if (element) main.append(element);
	}
	// `side`: the profile sits beside everything else when there is room.
	const side = main.querySelector(':scope > [data-profile="side"]');
	if (side && main.children.length > 1) {
		const rest = h(
			'div',
			{ class: 'rest' },
			...[...main.children].filter((child) => child !== side)
		);
		main.replaceChildren(side, rest);
		main.classList.add('with-side');
	}
	return main;
}
