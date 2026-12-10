/**
 * Copied from `atmo/editor/markdown.ts` (the current editor stays untouched until it is retired).
 * Markdown in and out of the text section's rich editor (`ui/MarkdownField.svelte`): what it shows
 * (`toHtml`), what it writes back (`toMarkdown`), and whether a text survives that trip
 * (`fitsRichEditor`). A text that does not is edited as plain markdown, so nothing in it is lost
 * on the first keystroke.
 */
import { marked } from 'marked';
import TurndownService from 'turndown';
import { sanitize } from '#lib/helpers/sanitize.ts';

const turndown = new TurndownService({
	headingStyle: 'atx',
	bulletListMarker: '-',
	codeBlockStyle: 'fenced',
	emDelimiter: '*'
});
// Strikethrough (`~~x~~`) is GFM; Turndown's core has no rule for it.
turndown.addRule('strike', {
	filter: ['del', 's'],
	replacement: (content) => `~~${content}~~`
});

const parse = (markdown: string) => marked.parse(markdown, { async: false }) as string;

/** The markdown as the page draws it: parsed, then sanitized. */
export const toHtml = (markdown: string): string => sanitize(parse(markdown));

/** What the rich editor writes back for its HTML. */
export const toMarkdown = (html: string): string => turndown.turndown(html);

/** Elements the rich editor keeps (StarterKit: paragraphs, headings 1–4, lists, quote, code, …). */
const SHOWN = new Set(
	'p h1 h2 h3 h4 ul ol li blockquote pre code strong b em i a br hr s del'.split(' ')
);

/**
 * Whether the rich editor can edit this text without losing anything: the parsed markdown is
 * what the sanitizer keeps (no raw HTML it drops, no comments), it has only elements the editor
 * knows, and its markdown comes back to the same HTML.
 */
export function fitsRichEditor(markdown: string): boolean {
	const raw = parse(markdown);
	// Escaped by the sanitizer or dropped by it (raw HTML, comments): not the editor's to keep.
	if (sanitize(raw) !== raw) return false;
	const tags = [...raw.matchAll(/<\/?([a-z][a-z0-9]*)/gi)].map((match) => match[1].toLowerCase());
	if (!tags.every((tag) => SHOWN.has(tag))) return false;
	return same(parse(toMarkdown(raw)), raw);
}

/** HTML the page draws the same: whitespace and `b`/`strong`, `i`/`em` spellings aside. */
const same = (a: string, b: string) => shape(a) === shape(b);
const shape = (html: string) =>
	html
		.replace(/<(\/?)b>/g, '<$1strong>')
		.replace(/<(\/?)i>/g, '<$1em>')
		.replace(/\s+/g, ' ')
		.replace(/ ?(<\/?(p|li|ul|ol|br|h\d|blockquote|pre|hr)\b[^>]*>) ?/g, '$1')
		.trim();
