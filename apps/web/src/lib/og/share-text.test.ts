import { expect, it } from 'vitest';
import { layoutDocument } from '#lib/home/iterations/edit-draft.ts';
import { layoutDefault } from '#lib/home/iterations/preview-choice.ts';
import { grid, place, words, written } from '#lib/home/iterations/preview-content.ts';
import { starterView } from '#lib/home/iterations/starter.ts';
import { viewStory } from '#lib/components/qr/story.ts';
import { miniParts } from '#lib/page/cards/miniature-parts.ts';
import { clean, label, markdownBlocks, printable } from '#lib/page/share-content.ts';
import { layoutNode, type OgNode } from './layouts.ts';
import { readShare } from './read.ts';
import { shareCard } from './share.ts';
import { corpus, payload, rich, typed, visible } from './share-text.corpus.ts';

const origin = 'https://atmo.page';
const theme = shareCard({ site: {}, page: {} }).theme;
function drawn(node: OgNode, out: string[] = []) {
	if (node.type === 'text') out.push(node.text);
	if (node.type === 'container') node.children?.forEach((child) => drawn(child, out));
	return out;
}
type Fields = Record<string, unknown>;
/** A Bento of four cards, the first one `lead`: the stored card, the first-publish Story's
 * phone projection and the owner's Story from the rendered view. */
function bento(lead: Fields) {
	const doc = layoutDocument('grid', layoutDefault('grid'), origin);
	doc.tasks = [];
	const page = doc.pages[0].value;
	const cards = [
		lead,
		...['Two', 'Three', 'Four'].map((text, i) => written(`t${i}`, 'text', { text }))
	];
	page.sections = [
		page.sections![0],
		grid(
			'texts',
			cards.map((card, i) => place(card, [0, i * 2, 8, 2], [(i % 2) * 4, i - (i % 2), 4, 2]))
		)
	] as never;
	const card = shareCard({ site: doc.site.value, page });
	const phone = readShare({ site: doc.site.value, page }, true);
	const { view } = starterView(doc, { media: (url) => url });
	const story = viewStory(view);
	const grids = [card.content.grid!, phone.grid!, story.grid!];
	return {
		card,
		og: drawn(layoutNode(card)),
		// The first card in each projection, and every word either Story draws in a cell.
		first: grids.map((mini) => mini.cells[0].card),
		cells: grids
			.slice(1)
			.flatMap((mini) =>
				mini.cells.flatMap(({ card }) =>
					miniParts(card, 400, 200, theme).flatMap((part) =>
						part.kind === 'line' ? [part.text] : []
					)
				)
			),
		stored: JSON.stringify(grids)
	};
}
const textCard = (text: string) => bento(written('lead', 'text', { text }));
/** A page without a Grid: the older page-wide tiles, in each layout that prints them. */
function tiles(lead: Fields) {
	const doc = layoutDocument('grid', layoutDefault('grid'), origin);
	const page = {
		...doc.pages[0].value,
		sections: [lead, words('b', 'Two'), words('c', 'Three'), words('d', 'Four')]
	};
	const card = shareCard({ site: doc.site.value, page }, 'bento');
	return {
		card,
		og: (['bento', 'links', 'profile'] as const).flatMap((layout) =>
			drawn(layoutNode(shareCard({ site: doc.site.value, page }, layout)))
		)
	};
}

it('prints only the label of a rich text link in a Bento, in the card and both Stories', () => {
	expect(rich).toBe('[Read](https://e.test/a_\\(b\\)?q=R7)');
	const { card, og, first, cells, stored } = textCard(rich);
	expect(card.layout).toBe('bento');
	expect(og).toContain('Read');
	expect(first).toMatchObject([{ text: 'Read' }, { text: 'Read' }, { text: 'Read' }]);
	expect(cells.filter((text) => text === 'Read')).toHaveLength(2);
	for (const printed of [...og, ...cells, stored]) expect(printed).not.toMatch(/R7|e\.test|\?|\)/);
});

it('prints the page’s words for the whole reviewed corpus in a Grid, and never a payload', () => {
	expect(Object.keys(visible).sort()).toEqual(Object.keys(corpus).sort());
	for (const [id, source] of Object.entries(corpus)) {
		const { og, first, cells, stored } = textCard(source);
		// Stored card, first-publish Story and owner Story hold the same words, cut only at the end.
		for (const card of first) {
			expect(card.kind).toBe('text');
			if (card.kind === 'text')
				expect([id, card.text]).toEqual([id, clean(visible[id], card.heading ? 65 : 120)]);
		}
		if (!typed.includes(id))
			for (const printed of [...og, ...cells, stored])
				expect([id, printed]).not.toEqual([id, expect.stringMatching(payload)]);
	}
});

it('reads the whole source before splitting or shortening the generic tiles', () => {
	for (const [id, source] of Object.entries(corpus)) {
		const { card, og } = tiles(words('a', source));
		expect(card.layout).toBe('bento');
		expect(card.content.grid).toBeUndefined();
		const text = clean(visible[id], 200);
		expect([id, card.content.tiles[0]]).toEqual([
			id,
			text.length < 2 ? { kind: 'text', text: 'Two' } : { kind: 'text', text }
		]);
		if (!typed.includes(id))
			for (const printed of og)
				expect([id, printed]).not.toEqual([id, expect.stringMatching(payload)]);
	}
	// A leading heading is the tile's title. Its definition and a comment are still not content.
	const { card, og } = tiles(
		words(
			'a',
			`# [Notes][x]\n\n${rich} more\n\n<!-- one\n\n# HIDDEN-R7\n\n-->\n\n[x]: /hidden?token=R7`
		)
	);
	expect(card.content.tiles[0]).toEqual({ kind: 'text', title: 'Notes', text: 'Read more' });
	for (const printed of og) expect(printed).not.toMatch(payload);
});

it('yields nothing for input it cannot read whole', () => {
	const link = '[Read](/hidden?token=R7)';
	expect(printable(`${'word '.repeat(3300)}${link}`)).toBe('');
	expect(markdownBlocks(`${link}${'x'.repeat(16_400)}`)).toEqual([]);
	expect(printable(`[Read](/hidden?token=R7${'x'.repeat(20_000)})`)).toBe('');
	expect(textCard(`${link} ${'word '.repeat(3300)}`).first).toMatchObject([
		{ text: '' },
		{ text: '' },
		{ text: '' }
	]);
	for (const value of [undefined, null, 5, {}, ['[Read](/hidden?token=R7)']])
		expect([printable(value), label(value), markdownBlocks(value)]).toEqual(['', '', []]);
	// Deep nesting ends in silence, not in raw source.
	expect(printable(`${'> '.repeat(40)}[Read](/hidden?token=R7)`)).not.toMatch(payload);
});

it('keeps blocks, ordinary words and punctuation', () => {
	expect(
		markdownBlocks(
			'# Title\n\nA **small** _log_ with `code`.\nSecond line.\n\n- one\n- [two](/hidden?token=R7)\n\n> quoted\n\n1. first'
		)
	).toEqual([
		{ text: 'Title', heading: 1 },
		{ text: 'A small log with code. Second line.' },
		{ text: 'one', bullet: true },
		{ text: 'two', bullet: true },
		{ text: 'quoted' },
		{ text: 'first', bullet: true }
	]);
	for (const text of [
		'Currently: a typeface for tram stops.',
		'Data: remix at 10:30 (live) [sic]',
		'3 < 4, and I <3 you > them',
		'Ask me about maps & type!',
		'AC/DC [live] (2025) C++ AT&T P!nk <3',
		'Will.i.am / A_B_C / Dave\\Smith'
	]) {
		expect(printable(text)).toBe(text);
		expect(label(text)).toBe(text);
		expect(textCard(text).stored).toContain(JSON.stringify(text).slice(1, -1));
	}
	expect(printable('Fish &amp; chips &lt;3')).toBe('Fish & chips <3');
});

it('prints titles, labels and names as written, and an address only as its web host', () => {
	const linked = (title: string, href = 'https://www.e.test/private?q=R7') =>
		({
			id: 'lead',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#link', uri: href, title }
		}) as Fields;
	for (const title of [
		'[Alex]: artist',
		'A <Team> Name',
		'Jane [design] & Sons <LA> / About:Blank',
		'Dave\\Smith',
		'[A][B]',
		'about:me Data:Science SMS:OK tel:co file:read Notes:Today',
		'Data:Science',
		'blob:fish and data: sets',
		'A<B, an example.',
		'snake_case_name and *stars*'
	]) {
		expect(label(title)).toBe(title);
		const cell = bento(linked(title));
		expect([title, ...cell.first]).toEqual([
			title,
			...Array(3).fill(expect.objectContaining({ kind: 'link', title, host: 'e.test' }))
		]);
		const generic = tiles(linked(title));
		expect(generic.card.content.tiles[0]).toMatchObject({ kind: 'link', title, host: 'e.test' });
		expect(generic.card.content.links[0]).toMatchObject({ title });
	}
	// A title that is nothing but an address: its host, like an untitled link. Never the path.
	for (const title of ['https://www.e.test/private?q=R7', '', ' https://e.test/a?q=R7 ']) {
		const cell = bento(linked(title));
		expect(cell.first).toMatchObject(Array(3).fill({ kind: 'link', title: '', host: 'e.test' }));
		expect(tiles(linked(title)).card.content.links[0]).toEqual({ title: 'e.test', host: 'e.test' });
		for (const printed of [...cell.og, ...cell.cells, cell.stored])
			expect(printed).not.toMatch(/R7|private|\?/);
	}
	// A host is never made up from an address that is not on the web.
	const script = bento(linked('', 'javascript://example.net/private?q=R7'));
	expect(script.stored).not.toMatch(/example\.net|R7|private/);
	expect(label('javascript://example.net/%0aalert(1)')).toBe('');
	expect(label('ftp://files.example/private')).toBe('');
	expect(label('data:text/html,<b>R7</b>')).toBe('');
	expect(label('blob:https://e.test/R7')).toBe('');
});
