import { describe, it, expect } from 'vitest';
import { marked } from 'marked';
import { sanitize } from './sanitize';

const markdown = (text: string) => sanitize(marked.parse(text) as string);

describe('sanitize', () => {
	it.each([
		'<svg><a href="&#106;avascript:alert(1)"><text y=20>x</text></a></svg>',
		'<a href="jav&#x09;ascript:alert(1)">x</a>',
		'<a href="JaVaScRiPt:alert(1)">x</a>',
		'<form action=javascript:alert(1)><button>x</button></form>',
		'<iframe src="javascript:alert(1)"></iframe>',
		'<iframe srcdoc="<script>alert(1)</script>">',
		'<img src=x onerror=alert(1)>',
		'<img src=x/onerror=alert(1)>',
		'<a href="https://x.test" onmouseover="alert(1)">x</a>',
		'<script>alert(1)</script>',
		'[x](javascript:alert(1))',
		'![x](javascript:alert(1))'
	])('removes executable content from %s', (payload) => {
		const html = markdown(payload);
		expect(html).not.toMatch(
			/javascript:|alert\(1\)<\/script|<script|<iframe|<form|<svg|\son\w+=/i
		);
		// Post HTML bypasses Markdown entirely, so also check the sanitizer directly.
		expect(sanitize(payload)).not.toMatch(
			/<(?:script|iframe|form|svg)\b|\son\w+=|(?:href|src|action)="(?:javascript|data|vbscript):/i
		);
	});

	it('keeps formatting, safe links and images', () => {
		const html = sanitize(
			'<h2>Title</h2><p><strong>a</strong> <em>b</em> <a href="https://x.test" target="_blank" rel="noopener noreferrer">link</a></p><img src="https://x.test/a.png" alt="a"><ul><li>c</li></ul>'
		);
		expect(html).toBe(
			'<h2>Title</h2><p><strong>a</strong> <em>b</em> <a href="https://x.test" target="_blank" rel="noopener noreferrer">link</a></p><img src="https://x.test/a.png" alt="a"><ul><li>c</li></ul>'
		);
	});

	it('only keeps syntax-highlighting classes', () => {
		expect(
			sanitize(
				'<pre><code class="hljs language-ts"><span class="hljs-keyword">const</span></code></pre>'
			)
		).toBe(
			'<pre><code class="hljs language-ts"><span class="hljs-keyword">const</span></code></pre>'
		);
		expect(sanitize('<span class="fixed inset-0 z-50">x</span>')).toBe('<span class>x</span>');
	});
});
