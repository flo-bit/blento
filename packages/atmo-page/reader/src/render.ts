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

/** The site's item page for a collection, as a path pattern such as `/blog/:rkey`. */
async function itemRoute(ctx: Context, collection: string, publication?: string) {
	for (const page of await ctx.pages()) {
		if (!hasParam(page.value.path)) continue;
		const bound = JSON.stringify(page.value.sections ?? []).includes(
			`"collection":"${collection}"`
		);
		const filter = /"publication":"([^"]+)"/.exec(JSON.stringify(page.value.sections ?? []))?.[1];
		if (bound && (!filter || !publication || filter === publication))
			return page.value.path as string;
	}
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
	full = false
): Promise<HTMLElement | null> {
	const { did, collection, rkey } = parseAtUri(uri);
	if (collection === 'site.standard.document') {
		if (full) return renderDocument(ctx, value);
		const route = await itemRoute(ctx, collection, value.site);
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
	if (collection === 'app.bsky.feed.post') {
		return h(
			'a',
			{ class: 'post', href: `https://bsky.app/profile/${did}/post/${rkey}` },
			h('p', {}, value.text ?? ''),
			h('time', {}, new Date(value.createdAt).toLocaleDateString('en', { dateStyle: 'medium' }))
		);
	}
	return null;
}

/** `inputs` + `generatedChildren`: runtime children of a list. Only `#repoRecords` is resolved. */
async function generatedChildren(ctx: Context, node: any): Promise<HTMLElement[]> {
	const generated = node.generatedChildren;
	const input = node.inputs?.find((entry: any) => entry.name === generated?.input);
	const binding = generated?.binding?.$type;
	if (input?.source?.$type !== 'page.atmo.source.atproto#repoRecords') return [];
	if (binding !== 'page.atmo.binding#documents' && binding !== 'page.atmo.binding#records')
		return [];
	let records = await ctx.repo.listRecords(
		input.source.repo ?? ctx.repo.did,
		input.source.collection
	);
	if (binding === 'page.atmo.binding#documents') {
		const publication = generated.binding.publication;
		records = records
			.filter((record) => !publication || record.value.site === publication)
			.sort((a, b) => String(b.value.publishedAt).localeCompare(String(a.value.publishedAt)));
	}
	const out: HTMLElement[] = [];
	for (const record of records.slice(0, generated.maxItems ?? input.source.limit ?? 50)) {
		const element =
			(await renderRecord(ctx, record.uri, record.value)) ??
			h('a', { class: 'item', href: '#' }, record.uri);
		out.push(element);
	}
	return out.length ? out : [h('p', { class: 'muted' }, 'Nothing here yet.')];
}

// --- Content ---------------------------------------------------------------------------------

/** Embeds are built here from the stored page URL; providers not on this list become links. */
function embedFrame(uri: string): HTMLElement | undefined {
	const url = new URL(uri);
	const frame = (src: string) =>
		h('iframe', { src, loading: 'lazy', allowfullscreen: '', title: 'Embedded content' });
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
			const title = content.title ?? content.uri.replace(/^https?:\/\//, '');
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
				loading: 'lazy'
			});
		case 'page.atmo.content#embed':
			return (
				embedFrame(content.uri) ??
				linkCard(safeHref(content.uri), content.title ?? new URL(content.uri).hostname)
			);
		case 'page.atmo.content#location': {
			const [lat, lon] = [Number(content.latitude), Number(content.longitude)];
			const span = 360 / 2 ** (content.zoom ?? 12);
			const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
			const box = [
				clamp(lon - span, 180),
				clamp(lat - span / 2, 85),
				clamp(lon + span, 180),
				clamp(lat + span / 2, 85)
			].join(',');
			return h('iframe', {
				class: 'map',
				loading: 'lazy',
				title: content.name ?? 'Map',
				src: `https://www.openstreetmap.org/export/embed.html?bbox=${box}&marker=${lat},${lon}`
			});
		}
		case 'page.atmo.content#recordRef': {
			// Either a stored URI, or the record named by the route of an item page.
			let uri: string | undefined = content.uri;
			const route = content.context;
			if (route?.$type === 'page.atmo.source.context#routeRecord') {
				const rkey = ctx.params[route.param ?? 'rkey'];
				uri = rkey && `at://${route.repo ?? ctx.repo.did}/${route.collection}/${rkey}`;
			}
			const value = uri?.startsWith('at://did:') ? await ctx.repo.getRecord(uri) : undefined;
			const filter = route?.filter;
			const passes =
				!filter ||
				(filter.$type === 'page.atmo.source.context#documentFilter' &&
					value?.site === filter.publication);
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

const span = (cell: any) =>
	cell
		? `${Number.isInteger(cell.x) ? cell.x + 1 : 'auto'} / span ${cell.width ?? 1}; ${Number.isInteger(cell.y) ? cell.y + 1 : 'auto'} / span ${cell.height ?? 1}`
		: undefined;

function decorate(element: HTMLElement, node: any): HTMLElement {
	element.id = node.id;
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

export async function renderNode(
	ctx: Context,
	node: any,
	top = false
): Promise<HTMLElement | null> {
	let body = await renderContent(ctx, node);
	// Unknown content: the stored fallback as a plain link or text card, else nothing.
	if (!body && node.content && node.fallback) {
		const { title, uri, description, image } = node.fallback;
		body = uri
			? linkCard(safeHref(uri), title, description, imageUrl(ctx, image))
			: h(
					'div',
					{ class: 'link' },
					h('strong', {}, title),
					description ? h('span', { class: 'muted' }, description) : null
				);
		body.dataset.fallback = '';
	}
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
		const columns = layout.default?.columns ?? 4;
		inner = h(
			'div',
			{ class: 'grid', 'data-rows': layout.rows === 'square' ? 'square' : 'auto' },
			...children
		);
		inner.style.cssText = `--cols:${columns};--cols-wide:${layout.wide?.columns ?? columns}`;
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
