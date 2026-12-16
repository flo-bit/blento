import { copy } from './preview-content.ts';
import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { cellOf, kindOf, openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { magazine } from './preview-magazine.ts';
import { media } from './preview-media.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const cid = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku';

/** Open the homepage with a blob CID in place of its local cover key. */
function open() {
	const repo = new FakeRepo(did);
	repo.blobs.set(cid, { bytes: new Uint8Array([1]), mimeType: 'image/webp' });
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const sections = JSON.parse(
		JSON.stringify(magazine(), (_, value) => (value?.$link ? { $link: cid } : value))
	);
	doc.pages[0].value = { ...doc.pages[0].value, sections };
	return { repo, ed: new EditorState(openEditor(repo.host(), doc), async () => doc) };
}
const node = (ed: EditorState, id: string) => ed.find(`preview-${id}`)!.node;

describe('Magazine in the editor', () => {
	it('has just one masthead, deck and picture above the stories', () => {
		const { ed } = open();
		expect(ed.content.map((section) => [section.id, kindOf(section)])).toEqual([
			['preview-cover', 'grid'],
			['preview-contents', 'links']
		]);
		expect(ed.content[0].children).toMatchObject([
			{ id: 'preview-name-page', content: { text: copy.name } },
			{ id: 'preview-deck', content: { text: copy.what } },
			{ id: 'preview-cover-photo', content: { alt: media.architecture.alt } }
		]);
	});

	it.each(['wide', 'default'] as const)('keeps the cover in place: %s', (arrangement) => {
		const { ed } = open();
		const cells = ed.content[0].children!.map((card) => cellOf(card, arrangement));
		const overlap = (a: (typeof cells)[0], b: (typeof cells)[0]) =>
			a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
		for (const [i, cell] of cells.entries()) {
			expect(cell.x + cell.width).toBeLessThanOrEqual(8);
			expect(cells.slice(i + 1).some((other) => overlap(cell, other))).toBe(false);
			const up = { ...cell, y: cell.y - 1 };
			expect(cell.y === 0 || cells.some((other, j) => j !== i && overlap(up, other))).toBe(true);
		}
	});

	it('gives every story a title and something to read', () => {
		const texts = (magazine()[1].children as { content: { text: string } }[]).map(
			({ content }) => content.text
		);
		expect(texts).toHaveLength(6);
		for (let i = 0; i < texts.length; i += 2) {
			expect(texts[i].trim()).not.toBe('');
			expect(texts[i + 1].length).toBeGreaterThan(100);
		}
	});

	it('uses an ordinary replaceable image with no saved crop', () => {
		const photo = magazine()[0].children!.find(({ id }) => id === 'preview-cover-photo')!;
		expect(photo.content).toMatchObject({
			image: { ref: { $link: 'architecture' } },
			alt: media.architecture.alt
		});
		expect(photo.style).not.toHaveProperty('imageFrame');
	});

	it('keeps edits to the name, deck and a single story through a save', async () => {
		const { repo, ed } = open();
		ed.setText(node(ed, 'name-page'), 'On the waterfront');
		ed.setText(node(ed, 'deck'), 'Photographs from the harbor.');
		ed.setText(node(ed, 'story-1-title'), 'Dusk');
		ed.setText(node(ed, 'story-1-text'), 'The fishing boats return.');
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(saved)).toEqual([]);
		const json = JSON.stringify(saved);
		for (const text of [
			'On the waterfront',
			'Photographs from the harbor.',
			'Dusk',
			'The fishing boats return.',
			'The soundtrack'
		])
			expect(json).toContain(`"text":"${text}"`);
	});
});
