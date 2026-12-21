import { marked, type Token, type Tokens } from 'marked';
import type { Item } from './types.ts';

/** The only media reference in a static preview is an owner blob, never a URL. */
export const rasterCid = /^b[a-z2-7]{20,100}$/;
export function blobRef(value: unknown) {
	const blob = value as { $type?: unknown; ref?: { $link?: unknown }; mimeType?: unknown } | null;
	const cid = blob?.ref?.$link;
	if (blob?.$type !== 'blob' || typeof cid !== 'string' || !rasterCid.test(cid)) return;
	if (
		typeof blob.mimeType !== 'string' ||
		!/^image\/(png|jpeg|webp|gif|avif|heic|heif)$/.test(blob.mimeType)
	)
		return;
	return { cid };
}

const players = new Map([
	['youtubeVideo', 'YouTube'],
	['video', 'Video'],
	['plyr-fm', 'plyr.fm'],
	['plyr-fm-collection', 'plyr.fm'],
	['spotify-list-embed', 'Spotify'],
	['apple-music-embed', 'Apple Music'],
	['soundcloud-embed', 'SoundCloud'],
	['bandcamp-embed', 'Bandcamp']
]);

/** Only carry fallback metadata on players that can actually use it. */
export function playerProvider({ cardType, cardData: data }: Item) {
	const provider = players.get(cardType);
	if (!provider || !data) return;
	if (provider === 'YouTube')
		return /^[a-zA-Z0-9_-]{11}$/.test(data.youtubeId) ? provider : undefined;
	if (provider === 'Video') {
		const video = data.video;
		return video?.$type === 'blob' &&
			/^video\//.test(video.mimeType) &&
			rasterCid.test(video.ref?.$link)
			? provider
			: undefined;
	}
	return typeof data.href === 'string' && data.href.startsWith('https://') ? provider : undefined;
}

/** A scheme needs a payload. Colons in titles like “Data: remix” are ordinary punctuation. */
export function playerTitle(value: unknown, limit = 52) {
	if (typeof value !== 'string') return '';
	const title = clean(plain(value.slice(0, 512)), 512);
	// Test the stored value too: stripping Markdown marks must not hide a target's scheme.
	return /:\/\/|\b(?:https?|blob|data|at):\S/i.test(`${value.slice(0, 512)} ${title}`)
		? ''
		: Array.from(title).slice(0, limit).join('');
}

/** Emoji have no glyphs in the card fonts; drop them instead of drawing boxes. */
export function clean(value: string | undefined, limit = 300): string {
	return Array.from(
		(value ?? '')
			.replace(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|\u{20E3}|[\u{1F3FB}-\u{1F3FF}]/gu, '')
			.replace(/[\p{Bidi_Control}]/gu, '')
			.replace(/[\p{Cc}\s]+/gu, ' ')
			.trim()
	)
		.slice(0, limit)
		.join('')
		.toWellFormed();
}

/** Markdown marks that would show as characters on the card. */
export function plain(value: string | undefined): string {
	return (value ?? '')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
		.replace(/(\*\*|__|\*|_|`|~~)(.+?)\1/g, '$2');
}

/** An address as the page would name it: an http(s) host, or nothing at all. */
function hostOnly(value: string) {
	if (!URL.canParse(value)) return '';
	const url = new URL(value);
	return /^https?:$/.test(url.protocol) && !url.username && !url.password
		? url.hostname.replace(/^www\./i, '')
		: '';
}

/** Markdown longer than this is not read at all: a cut could end inside a construct. */
const MAX_MARKDOWN = 16_384;
const ENTITIES: Record<string, string> = {
	'&amp;': '&',
	'&lt;': '<',
	'&gt;': '>',
	'&quot;': '"',
	'&#39;': "'",
	'&nbsp;': ' '
};
const decode = (text: string) =>
	text.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity]);

/** The visible words of inline tokens. A link is its label, an autolinked address its host.
 * Images, tags, comments and anything this does not know leave nothing. */
function inlineWords(tokens: Token[] | undefined, state: { raw: boolean }, depth: number): string {
	if (!tokens || depth > 12) return '';
	let out = '';
	for (const token of tokens) {
		if (token.type === 'html') {
			// `<script>`, `<style>` and the like: the page drops their content with them.
			state.raw = (token as Tokens.Tag).inRawBlock === true;
			if (/^<br\b/i.test(token.raw)) out += ' ';
			continue;
		}
		if (state.raw) continue;
		switch (token.type) {
			case 'text':
				out += (token as Tokens.Text).tokens
					? inlineWords((token as Tokens.Text).tokens, state, depth + 1)
					: decode((token as Tokens.Text).text);
				break;
			case 'escape':
			case 'codespan':
				out += (token as Tokens.Escape).text;
				break;
			case 'strong':
			case 'em':
			case 'del':
				out += inlineWords((token as Tokens.Strong).tokens, state, depth + 1);
				break;
			case 'br':
				out += ' ';
				break;
			case 'link': {
				const link = token as Tokens.Link & { autolink?: boolean };
				const label = inlineWords(link.tokens, state, depth + 1);
				// A typed web address is named by its host. A typed mail address is its own text.
				if (!link.autolink)
					out += /^[a-z][a-z0-9+.-]*:\/\/\S*$/i.test(label.trim()) ? hostOnly(label.trim()) : label;
				else
					out += /^https?:/i.test(link.href)
						? hostOnly(link.href)
						: /:\/\//.test(label)
							? ''
							: label;
				break;
			}
		}
	}
	return out;
}

export type TextBlock = { text: string; heading?: number; bullet?: true };

function blockWords(tokens: Token[] | undefined, out: TextBlock[], depth: number) {
	if (!tokens || depth > 12) return;
	const state = { raw: false };
	const add = (text: string, extra: Partial<TextBlock> = {}) => {
		const words = clean(text, 2000);
		if (words) out.push({ text: words, ...extra });
	};
	for (const token of tokens) {
		switch (token.type) {
			case 'heading':
				add(inlineWords((token as Tokens.Heading).tokens, state, depth + 1), {
					heading: (token as Tokens.Heading).depth
				});
				break;
			case 'paragraph':
				add(inlineWords((token as Tokens.Paragraph).tokens, state, depth + 1));
				break;
			case 'text': {
				const text = token as Tokens.Text;
				add(text.tokens ? inlineWords(text.tokens, state, depth + 1) : decode(text.text));
				break;
			}
			case 'code':
				add((token as Tokens.Code).text);
				break;
			case 'blockquote':
				blockWords((token as Tokens.Blockquote).tokens, out, depth + 1);
				break;
			case 'list':
				for (const item of (token as Tokens.List).items) {
					const start = out.length;
					blockWords(item.tokens, out, depth + 1);
					if (out[start] && !out[start].heading) out[start].bullet = true;
				}
				break;
			case 'table': {
				const table = token as Tokens.Table;
				for (const row of [table.header, ...table.rows])
					add(row.map((cell) => inlineWords(cell.tokens, state, depth + 1)).join(' '));
				break;
			}
			// A definition, an HTML block or comment, a rule, and anything unknown: nothing.
		}
	}
}

/** Markdown as the blocks of words a reader sees, read with the page's own parser over the
 * whole source before anything is split or shortened. A link keeps its label. No target,
 * title, definition, image, comment or markup is ever copied. Oversized or unreadable input
 * yields nothing rather than a guess. */
export function markdownBlocks(value: unknown): TextBlock[] {
	if (typeof value !== 'string' || value.length > MAX_MARKDOWN) return [];
	const out: TextBlock[] = [];
	try {
		const tokens = marked.lexer(value);
		// The page removes `<script>` and `<style>` with everything between them, across
		// paragraphs and code blocks alike. Where a body has such a tag as real HTML, do not
		// guess which words remain: print none. Code that merely shows a tag is not HTML.
		let stripped = false;
		marked.walkTokens(tokens, (token) => {
			if (token.type === 'html' && /<\/?(?:script|style)(?![\w-])/i.test(token.raw))
				stripped = true;
		});
		if (stripped) return [];
		blockWords(tokens, out, 0);
	} catch {
		return [];
	}
	return out;
}

/** Printable words for a share image from a stored Markdown body. */
export function printable(value: unknown, limit = 300): string {
	return clean(
		markdownBlocks(value)
			.map((block) => block.text)
			.join(' '),
		limit
	);
}

/** A stored title, label or name: literal text, exactly as the page shows it. Only a value
 * that is nothing but an address is named by its web host, or not at all. */
export function label(value: unknown, limit = 300): string {
	if (typeof value !== 'string') return '';
	const text = clean(value.slice(0, 2048), 2048);
	if (/^[a-z][a-z0-9+.-]*:\/\/\S*$/i.test(text)) return clean(hostOnly(text), limit);
	// An executable or embedded payload, not a name such as “Data:Science”.
	return /^(?:javascript|vbscript):\S|^data:[\w.+-]+\/[\w.+-]+[;,]|^blob:\w+:/i.test(text)
		? ''
		: clean(text, limit);
}
