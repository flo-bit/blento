import { marked } from 'marked';
import { all, createLowlight } from 'lowlight';
import { sanitize } from '#lib/page/sanitize.ts';

// Posts are rendered here only: every highlight.js language is about 310 KB of gzipped JavaScript.
const lowlight = createLowlight(all);

function hastToHtml(node: any): string {
	if (node.type === 'text') return escapeHtml(node.value);
	if (node.type === 'element') {
		const cls = node.properties?.className?.join(' ');
		const children = (node.children || []).map(hastToHtml).join('');
		return cls ? `<span class="${cls}">${children}</span>` : `<span>${children}</span>`;
	}
	if (node.type === 'root' || node.children) {
		return (node.children || []).map(hastToHtml).join('');
	}
	return '';
}

function escapeHtml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

const renderer = new marked.Renderer();
renderer.link = ({ href, title, text }) =>
	`<a target="_blank" rel="noopener noreferrer" href="${href}" title="${title ?? ''}">${text}</a>`;
renderer.code = ({ text, lang }) => {
	let highlighted: string;
	try {
		const tree =
			lang && lowlight.registered(lang)
				? lowlight.highlight(lang, text)
				: lowlight.highlightAuto(text);
		highlighted = hastToHtml(tree);
	} catch {
		highlighted = escapeHtml(text);
	}
	return `<pre><code class="hljs${lang ? ` language-${lang}` : ''}">${highlighted}</code></pre>`;
};

/** A post's Markdown as sanitized HTML with highlighted code. */
export function renderPost(markdown: string): string {
	return sanitize(marked.parse(markdown, { renderer }) as string);
}
