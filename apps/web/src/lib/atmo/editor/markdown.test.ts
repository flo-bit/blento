import { describe, expect, it } from 'vitest';
import { fitsRichEditor, toHtml, toMarkdown } from './markdown.ts';

/** What the rich editor writes for a text after one keystroke at its end: its HTML, back. */
const afterEdit = (markdown: string) => toMarkdown(toHtml(markdown));

describe('the text section’s rich editor', () => {
	it('edits the markdown it can show, and writes it back the same', () => {
		for (const text of [
			'## Hello there\n\nWe make **maps**.',
			'- a\n- b',
			'1. one\n2. two',
			'> a quote',
			'```js\nconst a = 1;\n```',
			'a `code` and [a link](https://example.com)',
			'*em* and **strong**',
			'~~struck~~ text',
			'#### Small heading'
		]) {
			expect(fitsRichEditor(text), text).toBe(true);
			expect(toHtml(afterEdit(text)), text).toBe(toHtml(text));
		}
	});

	it('strikethrough comes back as ~~', () => {
		expect(afterEdit('a ~~x~~ b')).toBe('a ~~x~~ b');
	});

	it('leaves to the plain field what it would lose', () => {
		for (const text of [
			'<iframe src="https://example.com"></iframe>',
			'<script>alert(1)</script>',
			'<style>p{color:red}</style>',
			'a <!-- note --> b',
			'<object data="x"></object>',
			'<form><input></form>',
			'![alt](https://example.com/a.png)',
			'| a | b |\n| - | - |\n| 1 | 2 |',
			'<details><summary>s</summary>t</details>',
			'<span style="color:red">red</span>',
			'- [ ] a task',
			'##### h5'
		]) {
			expect(fitsRichEditor(text), text).toBe(false);
		}
	});
});
