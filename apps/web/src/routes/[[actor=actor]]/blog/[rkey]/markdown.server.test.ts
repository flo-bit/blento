import { all } from 'lowlight';
import { expect, it } from 'vitest';
import { renderPost } from './markdown.server';

const fence = (lang: string, code: string) => '```' + lang + '\n' + code + '\n```';

it('highlights common and rare languages', () => {
	expect(renderPost(fence('js', 'const a = "<b>";'))).toBe(
		'<pre><code class="hljs language-js"><span class="hljs-keyword">const</span> a = <span class="hljs-string">&quot;&lt;b&gt;&quot;</span>;</code></pre>'
	);
	expect(renderPost(fence('1c', 'Если А Тогда'))).toContain(
		'<span class="hljs-keyword">Если</span>'
	);
	for (const lang of Object.keys(all))
		expect(renderPost(fence(lang, 'x'))).toContain(`<code class="hljs language-${lang}">`);
});

it('guesses the language when a block names none, or one it does not know', () => {
	for (const lang of ['', 'nope'])
		expect(renderPost(fence(lang, '#include <a.h>'))).toContain('<span class="hljs-meta">#');
});

it('escapes code and removes unsafe markup', () => {
	const html = renderPost(
		`${fence('nope"><img src=x onerror=alert(1)>', '</code><script>alert(1)</script>')}\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1))`
	);
	expect(html).not.toMatch(/<script|onerror=|href="javascript/i);
	expect(html).toContain('&lt;');
});
