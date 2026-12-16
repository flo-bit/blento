import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { cellOf, openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { copy } from './preview-content.ts';
import { music } from './preview-music.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const cid = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku';

function open() {
	const repo = new FakeRepo(did);
	repo.blobs.set(cid, { bytes: new Uint8Array([1]), mimeType: 'image/webp' });
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const sections = JSON.parse(
		JSON.stringify(music(), (_, value) => (value?.$link ? { $link: cid } : value))
	);
	doc.pages[0].value = { ...doc.pages[0].value, sections };
	return { repo, ed: new EditorState(openEditor(repo.host(), doc), async () => doc) };
}
const node = (ed: EditorState, id: string) => ed.find(`preview-${id}`)!.node;

describe('Music', () => {
	it('keeps the sleeve and the list independently editable', () => {
		const [sleeve, list, liner, credits, resources] = music('https://local.test');
		expect(sleeve.id).toBe('preview-release');
		expect(sleeve.preset).toBe('grid');
		expect(sleeve.children?.map((node) => node.content)).toMatchObject([
			{ text: copy.name },
			{ text: copy.what },
			{ image: { ref: { $link: 'orbit' } } },
			{ text: 'Orbit' },
			{ text: 'Three electronic instrumentals' }
		]);
		expect(sleeve.children?.[2].id).toBe('preview-orbit');
		expect(list).toMatchObject({ id: 'preview-tracks', preset: 'links' });
		expect(list.children?.map((node) => node.content)).toMatchObject([
			{ title: 'Near Side', uri: 'https://atmo.page/home/preview/music/near-side.mp3' },
			{ title: 'Transit', uri: 'https://atmo.page/home/preview/music/transit.mp3' },
			{ title: 'Afterglow', uri: 'https://atmo.page/home/preview/music/afterglow.mp3' }
		]);
		expect([liner.preset, credits.preset]).toEqual(['text', 'text']);
		expect(resources.children?.map((node) => node.content)).toMatchObject([
			{ title: copy.try, uri: 'https://local.test/edit/try' }
		]);
	});

	it.each(['wide', 'default'] as const)('locks its cards together: %s', (arrangement) => {
		const { ed } = open();
		for (const section of ed.content.filter(({ preset }) => preset === 'grid')) {
			const cells = section.children!.map((card) => cellOf(card, arrangement));
			const overlap = (a: (typeof cells)[0], b: (typeof cells)[0]) =>
				a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
			for (const [i, cell] of cells.entries()) {
				expect(cell.x + cell.width).toBeLessThanOrEqual(8);
				expect(cells.slice(i + 1).some((other) => overlap(cell, other))).toBe(false);
				const up = { ...cell, y: cell.y - 1 };
				expect(cell.y === 0 || cells.some((other, j) => j !== i && overlap(up, other))).toBe(true);
			}
		}
	});

	it('saves changes to the sleeve, liner notes and an individual recording', async () => {
		const { repo, ed } = open();
		ed.setText(node(ed, 'name-page'), 'Night Songs');
		ed.setText(node(ed, 'record'), 'A different record');
		ed.setText(node(ed, 'liner'), 'New liner notes');
		const second = node(ed, 'transit');
		ed.editCard(second, {
			...ed.settingsOf(second),
			title: 'New track',
			href: 'https://local.test/new.mp3'
		});
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(saved)).toEqual([]);
		const text = JSON.stringify(saved);
		for (const kept of [
			'Night Songs',
			'A different record',
			'New liner notes',
			'New track',
			'https://local.test/new.mp3',
			'near-side.mp3',
			'afterglow.mp3',
			'/edit/try'
		])
			expect(text).toContain(kept);
		expect(text).not.toContain('transit.mp3');
	});
});
