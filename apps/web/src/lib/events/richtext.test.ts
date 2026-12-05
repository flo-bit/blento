import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { RichText } from '@atmo-dev/kit';
import { parseRichText, richTextToPlainText } from '@atmo-dev/kit/richtext';

// Exercise the installed Kit package: event descriptions must be safe in the initial HTML,
// before hydration or any client-side sanitization can run.
describe('Kit event description rendering', () => {
	it.each([
		'<img src=x onerror="window.__xss=1">',
		'<svg><a href="&#106;avascript:window.__xss=1">click</a></svg>',
		'[click](javascript:window.__xss=1)',
		'<iframe srcdoc="<script>window.__xss=1</script>"></iframe>',
		'<math><mtext><table><mglyph><style><!--</style><img title="--><img src=x onerror=window.__xss=1>">'
	])('does not turn untrusted Markdown into executable HTML: %s', (text) => {
		const content = parseRichText(text, { markdown: true, detectLinks: true });
		const { body } = render(RichText, { props: { content } });
		expect(body).not.toMatch(/<(?:script|svg|math|iframe|style|img)\b/i);
		expect(body).not.toMatch(/<a\b[^>]*href="(?:javascript|data|vbscript):/i);
	});

	it('rejects executable facet destinations without dropping their text', () => {
		const content = parseRichText('click', {
			markdown: true,
			facets: [
				{
					index: { byteStart: 0, byteEnd: 5 },
					features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'javascript:window.__xss=1' }]
				}
			]
		});
		const { body } = render(RichText, { props: { content } });
		expect(body).toContain('click');
		expect(body).not.toContain('<a');
	});

	it('preserves Markdown formatting and safe links', () => {
		const content = parseRichText('# Title\n\n**Bold** [site](https://example.com)', {
			markdown: true,
			detectLinks: true
		});
		const { body } = render(RichText, { props: { content, headingOffset: 1 } });
		expect(body).toMatch(/<h2\b/);
		expect(body).toMatch(/<strong\b/);
		expect(body).toContain('href="https://example.com/"');
		expect(body).toContain('rel="noopener noreferrer nofollow ugc"');
		expect(richTextToPlainText(content)).toBe('Title\n\nBold site');
	});

	it('renders delimiter runs without invoking the vulnerable recursive tokenizer', () => {
		const text = 'Signature: ' + '_'.repeat(100);
		const content = parseRichText(text, { detectLinks: true });
		expect(richTextToPlainText(content)).toBe(text);
		expect(render(RichText, { props: { content } }).body).toContain(text);
	});
});
