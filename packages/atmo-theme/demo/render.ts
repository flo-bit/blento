/**
 * A small renderer for `page.atmo` pages, used for the classic-1 comparison and the preset
 * screenshots. It is a harness, not the app's renderer: it draws the common card kinds with the
 * layout numbers of today's Blento and takes every theme decision from this package.
 */
import { marked } from 'marked';
import {
	SCOPE_ATTRIBUTE,
	nodeColorVars,
	resolveTheme,
	themeAttributes,
	themeToCss,
	type ThemeColor,
	type ThemeInput
} from '../src/index.ts';

type Data = Record<string, any>;

export interface RenderInput {
	did: string;
	site: Data;
	page: Data;
	/** `app.bsky.actor.profile` of the owner. */
	profile?: Data;
	blobUrl: (did: string, cid: string) => string;
	/** Replaces the stored theme (preset screenshots). */
	theme?: ThemeInput;
	/** Extra `<head>` content: the stylesheet links. */
	head?: string;
}

const escape = (value: unknown) =>
	String(value ?? '').replace(
		/[&<>"']/g,
		(char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!
	);

const renderer = new marked.Renderer();
renderer.html = ({ text }) => escape(text);
renderer.link = ({ href, text }) =>
	/^(https?:\/\/|mailto:)/.test(href) ? `<a href="${escape(href)}">${text}</a>` : text;
renderer.image = ({ text }) => escape(text);
const markdown = (text: string) => marked.parse(text, { renderer, async: false }) as string;

/** Font size and line height per text size: Tailwind's `text-*` pairs, as Blento uses them. */
const SIZES: Record<string, string> = {
	sm: '0.875rem/1.25rem',
	md: '1rem/1.5rem',
	lg: '1.125rem/1.75rem',
	xl: '1.25rem/1.75rem',
	'2xl': '1.5rem/2rem',
	'3xl': '1.875rem/2.25rem',
	'4xl': '2.25rem/2.5rem',
	'5xl': '3rem/1'
};

const LINK_ICON =
	'<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244"/></svg>';

function host(uri: string): string {
	try {
		return new URL(uri).hostname;
	} catch {
		return '';
	}
}

function content(node: Data, input: RenderInput): { html: string; surface?: string } {
	const type = String(node.content?.$type ?? '').replace('page.atmo.content#', '');
	const presentation = String(node.presentation?.$type ?? '').replace(
		'page.atmo.presentation#',
		''
	);
	const style: Data = node.style ?? {};
	const [fontSize, lineHeight] = (SIZES[style.textSize] ?? '').split('/');
	const size = fontSize ? ` style="font-size:${fontSize};line-height:${lineHeight}"` : '';
	const align = ` data-align="${escape(style.align ?? 'start')}"`;
	const blob = (image: Data | undefined) =>
		image?.image?.ref?.$link ? input.blobUrl(input.did, image.image.ref.$link) : undefined;
	const c: Data = node.content ?? {};

	if (type === 'text' && presentation === 'heading') {
		return {
			html: `<div class="heading"${size}${align} data-valign="${escape(style.verticalAlign ?? 'center')}">${escape(c.text)}</div>`,
			surface: 'transparent'
		};
	}
	if (type === 'text') {
		const body = c.format === 'markdown' ? markdown(String(c.text ?? '')) : escape(c.text);
		return {
			html: `<div class="text"${size}${align} data-valign="${escape(style.verticalAlign ?? 'top')}"><span>${body}</span></div>`
		};
	}
	if (type === 'link' && presentation === 'button') {
		return {
			html: `<a class="button" href="${escape(c.uri)}"><span>${escape(c.title)}</span></a>`,
			surface: 'transparent'
		};
	}
	if (type === 'image' || (type === 'link' && presentation === 'image')) {
		const src = blob(type === 'image' ? c : c.image);
		return {
			html:
				(src ? `<img class="image" src="${escape(src)}" alt="">` : '') +
				(type === 'link' && c.title ? `<div class="image-title">${escape(c.title)}</div>` : '')
		};
	}
	if (type === 'link' && presentation === 'icon') {
		return {
			html: `<a class="icon" href="${escape(c.uri)}">${escape(c.title ?? host(c.uri))}</a>`
		};
	}
	if (type === 'link') {
		const icon = blob(c.icon);
		const preview = blob(c.image);
		return {
			html: `<a class="link" href="${escape(c.uri)}"><div><div class="link-icon">${icon ? `<img src="${escape(icon)}" alt="">` : LINK_ICON}</div><div class="link-title">${escape(c.title)}</div><div class="link-host">${escape(host(c.uri))}</div></div>${preview ? `<img class="link-preview" src="${escape(preview)}" alt="">` : ''}</a>`
		};
	}
	return {
		// A stand-in for content this harness does not draw; not part of the comparison.
		html: `<div class="other" data-probe-skip>${escape(node.fallback?.title ?? node.label ?? type)}</div>`
	};
}

function card(node: Data, input: RenderInput): string {
	const style: Data = node.style ?? {};
	const narrow: Data = node.placement?.default ?? {};
	const wide: Data = node.placement?.wide ?? narrow;
	const rendered = content(node, input);
	const stored = ['base', 'accent', 'transparent'].includes(style.surface) ? style.surface : null;
	const surface = stored ?? rendered.surface ?? 'base';
	// A card with its own colour sets its own accent ramp; the theme's roles follow it.
	const own =
		style.color && surface === 'accent'
			? ` ${SCOPE_ATTRIBUTE} style="${Object.entries(nodeColorVars(style.color as ThemeColor))
					.map(([name, value]) => `${name}:${value}`)
					.join(';')}"`
			: '';
	const cell = `--x:${narrow.x ?? 0};--y:${narrow.y ?? 0};--w:${narrow.width ?? 1};--h:${narrow.height ?? 1};--xw:${wide.x ?? 0};--yw:${wide.y ?? 0};--ww:${wide.width ?? 1};--hw:${wide.height ?? 1}`;
	const label = node.label ? `<div class="label">${escape(node.label)}</div>` : '';
	return `<div class="cell" style="${cell}"><div class="card" id="${escape(node.id)}" data-surface="${surface}"${own}><div class="card-inner">${rendered.html}${label}</div></div></div>`;
}

function grid(node: Data, input: RenderInput): string {
	const children: Data[] = node.children ?? [];
	const rows = (mode: 'default' | 'wide') =>
		children.reduce((max, child) => {
			const cell = child.placement?.[mode] ?? child.placement?.default ?? {};
			return Math.max(max, (cell.y ?? 0) + (cell.height ?? 1));
		}, 0);
	return `<div class="grid">${children.map((child) => card(child, input)).join('')}<div class="spacer" style="--rows:${rows('default')};--rows-wide:${rows('wide')}"></div></div>`;
}

function profile(node: Data, input: RenderInput): string {
	const position = node.presentation?.position === 'top' ? 'top' : 'side';
	const avatar = input.profile?.avatar?.ref?.$link;
	const name = input.site.name ?? input.profile?.displayName ?? '';
	const description = input.site.description ?? input.profile?.description ?? '';
	const picture = avatar ? `<img src="${escape(input.blobUrl(input.did, avatar))}" alt="">` : '';
	return `<div class="profile" data-position="${position}"><div class="profile-inner"><div class="avatar" data-avatar>${picture}</div><div class="name">${escape(name)}</div><div class="description">${markdown(String(description))}</div></div></div>`;
}

export function renderPage(input: RenderInput): string {
	const theme = resolveTheme(
		input.theme ?? input.site.theme,
		input.theme ? null : input.page.theme
	);
	const attributes = Object.entries(themeAttributes(theme))
		.map(([name, value]) => ` ${name}="${escape(value)}"`)
		.join('');
	const sections: Data[] = input.page.sections ?? [];
	const profileNode = sections.find((node) => node.preset === 'profile');
	const position = profileNode
		? profileNode.presentation?.position === 'top'
			? 'top'
			: 'side'
		: 'none';
	const body = sections
		.filter((node) => node !== profileNode)
		.map((node) => (node.kind === 'container' ? grid(node, input) : ''))
		.join('');
	return `<!doctype html>
<html lang="en"${attributes}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(input.site.name ?? '')}</title>
${input.head ?? ''}
<style>${themeToCss(theme)}</style>
</head>
<body>
<div class="wrapper">${profileNode ? profile(profileNode, input) : ''}<div class="content" data-profile="${position}"><div></div><div class="column">${body}</div></div></div>
</body>
</html>
`;
}
