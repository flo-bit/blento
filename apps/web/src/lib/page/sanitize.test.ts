import { describe, it, expect } from 'vitest';
import { marked } from 'marked';
import { sanitize } from './sanitize.ts';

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

	// Payloads from the #358 review, as raw post HTML.
	it.each([
		'<a href="&#x6A;avascript&colon;alert(1)">x</a>',
		'<a href="java&Tab;script:alert(1)">x</a>',
		'<a href=javascript:alert(1)>x</a>',
		'<a href="javascript&#58;alert(1)">x</a>',
		'<a/href="javascript:alert(1)">x</a>',
		'<a href="&#0000106&#0000097&#0000118&#0000097&#0000115&#0000099&#0000114&#0000105&#0000112&#0000116&#0000058alert(1)">x</a>',
		'<svg onload=alert(1)>',
		'<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>',
		'<math><mtext><table><mglyph><style><!--</style><img title="--><img src=x onerror=alert(1)>">',
		'<form><button formaction=javascript:alert(1)>x</button></form>',
		'<video src=x poster="javascript:alert(1)" onerror=alert(1)></video>',
		'<details open ontoggle=alert(1)>',
		'<scr<script>ipt>alert(1)</script>',
		'<!--<img src="--><img src=x onerror=alert(1)//">',
		'<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
		'<a href="https://ok"\nonclick=alert(1)>x</a>',
		'<h2 id="x" onclick="alert(1)">x</h2>',
		'<p style="color:red" onmouseover="alert(1)">x</p>'
	])('removes executable content from raw HTML %s', (payload) => {
		expect(sanitize(payload)).not.toMatch(
			/<(?:script|iframe|form|svg|math|video)\b[^>]*\s(?:on\w+|src|poster)=|<script|\son\w+=|="\s*(?:javascript|data|vbscript)[:&]/i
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

	it('keeps plain colours and alignment in inline styles', () => {
		expect(sanitize('<span style="color:red">x</span>')).toBe('<span style="color:red;">x</span>');
		expect(
			sanitize('<span style="color: #ff0; background-color: rgb(1, 2, 3 / 50%)">x</span>')
		).toBe('<span style="color:#ff0; background-color:rgb(1, 2, 3 / 50%);">x</span>');
		expect(sanitize('<p style="text-align:center">x</p>')).toBe(
			'<p style="text-align:center;">x</p>'
		);
		expect(sanitize('<p align="center">x</p><div align="right">y</div>')).toBe(
			'<p align="center">x</p><div align="right">y</div>'
		);
	});

	it.each([
		'<span style="background:url(javascript:alert(1))">x</span>',
		'<span style="background-color:url(https://x.test/a.png)">x</span>',
		'<span style="color:var(--x)">x</span>',
		'<span style="color:expression(alert(1))">x</span>',
		'<span style="color:\\72 ed">x</span>',
		'<span style="color:rgb(1,2,3)url(x)">x</span>',
		'<span style="color:red;position:fixed;inset:0;z-index:99">x</span>',
		'<span style="color:red&#59;position:fixed">x</span>',
		'<p style="text-align:center;display:none">x</p>',
		'<span style="color:attr(title)">x</span>',
		'<span style="-moz-binding:url(x)">x</span>',
		'<span style="behavior:url(x.htc)">x</span>',
		'<span style="font-size:999px;width:100vw">x</span>'
	])('removes everything but colour and alignment from %s', (payload) => {
		expect(sanitize(payload)).not.toMatch(
			/url|var\(|expression|position|display|binding|behavior|attr\(|font-size|width|\\/i
		);
	});

	it.each([
		'<div style="color:red">x</div>',
		'<a href="https://x.test" style="color:red">x</a>',
		'<img src="https://x.test/a.png" style="color:red">',
		'<p align="javascript:alert(1)">x</p>'
	])('keeps no style or bad alignment elsewhere: %s', (payload) => {
		expect(sanitize(payload)).not.toMatch(/style=|align="/);
	});

	it('prefixes heading ids and same-document links to them', () => {
		expect(sanitize('<h2 id="intro">x</h2><a href="#intro">go</a>')).toBe(
			'<h2 id="user-content-intro">x</h2><a href="#user-content-intro">go</a>'
		);
		expect(sanitize('<a href="#">top</a>')).toBe('<a href="#">top</a>');
	});

	it.each(['location', 'cookie', 'forms', 'document', 'getElementById', 'top', 'self'])(
		'cannot clobber globals with id=%s',
		(id) => {
			expect(sanitize(`<h2 id="${id}">x</h2>`)).toBe(`<h2 id="user-content-${id}">x</h2>`);
		}
	);

	it.each([
		'<h2 id="a b">x</h2>',
		'<h2 id="a&quot; onclick=&quot;alert(1)">x</h2>',
		'<h2 id="-x">x</h2>',
		'<h2 id="x.y">x</h2>',
		'<h2 id="&#x61;">x</h2>',
		'<h2 id="__proto__">x</h2>'
	])('drops unsafe heading ids: %s', (payload) => {
		expect(sanitize(payload)).not.toMatch(/id="|onclick/);
	});

	it.each([
		'<img id="user" src="https://x.test/a.png">',
		'<a id="location" href="https://x.test">x</a>',
		'<p id="cookie">x</p>',
		'<img name="getElementById" src="https://x.test/a.png">',
		'<form name="forms"></form>'
	])('keeps no id or name outside headings: %s', (payload) => {
		expect(sanitize(payload)).not.toMatch(/\s(id|name)=/);
	});
});
