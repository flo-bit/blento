import { toUri } from '@atmo-dev/kit/page';
import { expect, it } from 'vitest';
import { layoutDocument } from '#lib/home/iterations/edit-draft.ts';
import { layoutDefault } from '#lib/home/iterations/preview-choice.ts';
import { grid, place, words, written } from '#lib/home/iterations/preview-content.ts';
import { starterView } from '#lib/home/iterations/starter.ts';
import { viewStory } from '#lib/components/qr/story.ts';
import { toMarkdown } from '#lib/page-editor/markdown.ts';
import { miniParts } from '#lib/page/cards/miniature-parts.ts';
import { printable } from '#lib/page/share-content.ts';
import { layoutNode, type OgNode } from './layouts.ts';
import { readShare } from './read.ts';
import { shareCard } from './share.ts';

// What the rich text link action stores for the word "Read" linked to an address with
// parentheses: the page shows only "Read".
const target = 'https://e.test/a_(b)?q=R7';
const rich = toMarkdown(`<p><a href="${toUri(target)}">Read</a></p>`);
const reference = '[See][x]\n\n[x]: https://e.test/?q=R7';
const long = `[See](https://e.test/?q=R7${'x'.repeat(500)})`;
const leak = /R7|e\.test|q=|\?|\)|xxx|HIDDEN|\[x\]/;

function drawn(node: OgNode, out: string[] = []) {
	if (node.type === 'text') out.push(node.text);
	if (node.type === 'container') node.children?.forEach((child) => drawn(child, out));
	return out;
}
/** A Bento of four Text cards, the first holding `text`: stored card, and the owner's view. */
function bento(text: string) {
	const doc = layoutDocument('grid', layoutDefault('grid'), 'https://atmo.page');
	doc.tasks = [];
	const page = doc.pages[0].value;
	page.sections = [
		page.sections![0],
		grid(
			'texts',
			[text, 'Two', 'Three', 'Four'].map((value, i) =>
				place(
					written(`t${i}`, 'text', { text: value }),
					[0, i * 2, 8, 2],
					[(i % 2) * 4, i - (i % 2), 4, 2]
				)
			)
		)
	] as never;
	const card = shareCard({ site: doc.site.value, page });
	const phone = readShare({ site: doc.site.value, page }, true);
	const { view } = starterView(doc, { media: (url) => url });
	const story = viewStory(view);
	// Every word either Story path draws in a cell, at any size.
	const cells = [phone.grid!, story.grid!].flatMap((mini) =>
		mini.cells.flatMap(({ card }) =>
			miniParts(card, 400, 200, card0.theme).flatMap((part) =>
				part.kind === 'line' ? [part.text] : []
			)
		)
	);
	return {
		card,
		og: drawn(layoutNode(card)),
		cells,
		stored: JSON.stringify([card.content.grid, phone.grid, story.grid])
	};
}
const card0 = shareCard({ site: {}, page: {} });

it('prints only the label of a rich text link in a Bento, in the card and both Stories', () => {
	expect(rich).toBe('[Read](https://e.test/a_\\(b\\)?q=R7)');
	const { card, og, cells, stored } = bento(rich);
	expect(card.layout).toBe('bento');
	expect(og).toContain('Read');
	expect(cells.filter((text) => text === 'Read')).toHaveLength(2);
	for (const printed of [...og, ...cells, stored]) expect(printed).not.toMatch(/R7|e\.test|\?|\)/);
});

it('fails closed on references, comments, markup and targets cut by the input limit', () => {
	for (const [text, label] of [
		['[See](https://e.test/?q=R7)', 'See'],
		[reference, 'See'],
		[long, 'See'],
		['See <!-- HIDDEN -->', 'See'],
		['See <!-- HIDDEN\nstill HIDDEN --> you', 'See you'],
		['See <a href="https://e.test/?q=R7">there</a><script>HIDDEN()</script>', 'See there'],
		['See ![HIDDEN](https://e.test/p.png?q=R7 "HIDDEN") it', 'See it'],
		['See [it](<https://e.test/a b?q=R7> "HIDDEN")', 'See it'],
		// Past the Grid's 512 character input, the rest of a broken target is dropped.
		[`See [it](https://e.test/?q=R7${'x'.repeat(900)})`, 'See it'],
		[`${'word '.repeat(100)}[it](https://e.test/?q=R7)`, undefined]
	] as const) {
		const { og, cells, stored } = bento(text);
		if (label) {
			expect([text, og]).toEqual([text, expect.arrayContaining([label])]);
			expect(cells.filter((value) => value === label)).toHaveLength(2);
		}
		for (const printed of [...og, ...cells, stored])
			expect([text, printed]).not.toEqual([text, expect.stringMatching(leak)]);
	}
});

it('keeps ordinary words and punctuation exactly as they were', () => {
	for (const text of [
		'Currently: a typeface for tram stops.',
		'Data: remix at 10:30 (live) [sic]',
		'3 < 4, and I <3 you > them',
		'Ask me about maps & type!'
	]) {
		expect(printable(text)).toBe(text);
		expect(bento(text).stored).toContain(JSON.stringify(text).slice(1, -1));
	}
	expect(printable('**Bold** and _soft_ `code`\n\n- item')).toBe('Bold and soft code item');
	// A typed address keeps its host. A scheme that is not the web prints nothing.
	expect(printable('Find me at https://www.e.test/me?q=R7.')).toBe('Find me at e.test');
	expect(printable('javascript://e.test/%0aalert(1) mailto:me@e.test data:text/plain,R7')).toBe('');
	expect(printable(5)).toBe('');
});

it('uses the same words for the generic tiles of a page without a Grid', () => {
	const doc = layoutDocument('grid', layoutDefault('grid'), 'https://atmo.page');
	const page = {
		...doc.pages[0].value,
		sections: [
			words('a', reference),
			words('b', `# [Notes][x]\n\n${rich} more`),
			words('c', long),
			words('d', 'See <!-- HIDDEN -->'),
			{
				id: 'link',
				kind: 'leaf',
				content: {
					$type: 'page.atmo.content#link',
					uri: 'https://e.test/private?q=R7',
					title: '[Alpha](https://e.test/?q=R7)'
				}
			}
		]
	};
	const card = shareCard({ site: doc.site.value, page }, 'bento');
	expect(card.layout).toBe('bento');
	expect(card.content.grid).toBeUndefined();
	expect(card.content.tiles).toMatchObject([
		{ kind: 'text', text: 'See' },
		{ kind: 'text', title: 'Notes', text: 'Read more' },
		{ kind: 'text', text: 'See' },
		{ kind: 'text', text: 'See' },
		{ kind: 'link', title: 'Alpha', host: 'e.test' }
	]);
	for (const layout of ['bento', 'links', 'profile', 'editorial'] as const)
		for (const printed of drawn(layoutNode(shareCard({ site: doc.site.value, page }, layout))))
			expect(printed).not.toMatch(/R7|\?|HIDDEN|\[x\]|private/);
});

it('never invents a host for a Grid link that is not a web address', () => {
	const cell = (href: string, title = '') => {
		const doc = layoutDocument('grid', layoutDefault('grid'), 'https://atmo.page');
		const node = doc.pages[0].value.sections![1].children![0];
		node.content = { $type: 'page.atmo.content#link', uri: href as never, title };
		delete node.presentation;
		const { view } = starterView(doc, { media: (url) => url });
		return JSON.stringify(
			viewStory(view).grid ?? shareCard({ site: doc.site.value, page: doc.pages[0].value }).content
		);
	};
	expect(cell('javascript://example.net/private?q=R7')).not.toMatch(/example\.net|R7/);
	expect(cell('https://www.e.test/private?q=R7')).toContain('"host":"e.test"');
	expect(cell('https://e.test/private?q=R7', 'https://e.test/private?q=R7')).not.toMatch(
		/R7|private/
	);
});
