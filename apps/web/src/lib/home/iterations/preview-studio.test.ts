import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { cellOf, kindOf, openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { studio } from './preview-studio.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const cid = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku';

/** Studio in the real editor. An uploaded blob's CID stands in for the preview's media keys. */
function open() {
	const repo = new FakeRepo(did);
	repo.blobs.set(cid, { bytes: new Uint8Array([1]), mimeType: 'image/webp' });
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const sections = JSON.parse(
		JSON.stringify(studio(), (_, value) => (value?.$link ? { $link: cid } : value))
	);
	doc.pages[0].value = { ...doc.pages[0].value, sections };
	return { repo, ed: new EditorState(openEditor(repo.host(), doc), async () => doc) };
}
const node = (ed: EditorState, id: string) => ed.find(`preview-${id}`)!.node;

describe('Studio in the editor', () => {
	it('opens as ordinary sections with stable ids', () => {
		const { ed } = open();
		expect(ed.content.map((section) => [section.id, kindOf(section)])).toEqual([
			['preview-opening', 'grid'],
			['preview-beach', 'card'],
			['preview-print-credit', 'text']
		]);
		expect(studio()).toEqual(studio());
	});

	it.each(['wide', 'default'] as const)('locks the spread together: %s', (arrangement) => {
		const { ed } = open();
		const cells = ed.content[0].children!.map((card) => cellOf(card, arrangement));
		const overlap = (a: (typeof cells)[0], b: (typeof cells)[0]) =>
			a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
		for (const [i, cell] of cells.entries()) {
			expect(cell.x + cell.width).toBeLessThanOrEqual(8);
			expect(cells.slice(i + 1).some((other) => overlap(cell, other))).toBe(false);
			// No card could move up: that is what the editor would do with it.
			const up = { ...cell, y: cell.y - 1 };
			expect(cell.y === 0 || cells.some((other, j) => j !== i && overlap(up, other))).toBe(true);
		}
	});

	it('has the whole name in one card', () => {
		const { ed } = open();
		const texts = ed.content[0].children!.map(({ content }) => (content as { text?: string }).text);
		expect(texts.filter((text) => text?.includes('atmo'))).toEqual(['atmo.page']);
	});

	it('swaps name, crops, sections and order through a save', async () => {
		const { repo, ed } = open();
		const before = cellOf(node(ed, 'architecture'), 'wide');
		ed.setText(node(ed, 'name-atmo'), 'Marguerite Delacroix');
		ed.setText(node(ed, 'stairs'), 'North wall');
		ed.setBlock(node(ed, 'beach'), { height: 'regular' });
		ed.setSectionLook(node(ed, 'opening'), { space: 'compact' });
		ed.moveSection(node(ed, 'beach'), -1);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();

		const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value as {
			sections: { id: string; children: { id: string; content: { text?: string } }[] }[];
		};
		expect(validateRecord(saved)).toEqual([]);
		expect(saved.sections.map(({ id }) => id).filter((id) => id.startsWith('preview-'))).toEqual([
			'preview-beach',
			'preview-opening',
			'preview-print-credit'
		]);
		const spread = saved.sections.find(({ id }) => id === 'preview-opening')!.children;
		expect(spread.map(({ content }) => content.text)).toEqual(
			expect.arrayContaining(['Marguerite Delacroix', 'North wall'])
		);
		expect(cellOf(spread.find(({ id }) => id === 'preview-architecture') as never, 'wide')).toEqual(
			before
		);
	});
});
