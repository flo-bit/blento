import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { cellOf, openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { music } from './preview-music.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const release = 'https://plyr.fm/album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s';

function open() {
	const repo = new FakeRepo(did);
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	doc.pages[0].value = { ...doc.pages[0].value, sections: music() };
	return { repo, ed: new EditorState(openEditor(repo.host(), doc), async () => doc) };
}
const node = (ed: EditorState, id: string) => ed.find(`preview-${id}`)!.node;

describe('Music', () => {
	it('stores an ordinary collection, separate masthead and credited listening notes', () => {
		const [sleeve, liner] = music();
		expect(sleeve.preset).toBe('grid');
		expect(sleeve.children).toMatchObject([
			{ content: { text: 'Orbit' } },
			{ content: { text: 'Vol. 01' } },
			{ content: { provider: 'plyrfm', uri: release }, style: { look: 'album' } }
		]);
		expect(liner.content).toMatchObject({ text: expect.stringContaining('David Hawk') });
		expect(JSON.stringify(music())).not.toMatch(/\.mp3|playAudio|audioCover|\$link|\/edit\/try/);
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

	it('changes the collection by link and preserves its Look through undo, redo and save', async () => {
		const { repo, ed } = open();
		ed.setText(node(ed, 'name-page'), 'Night Songs');
		ed.setText(node(ed, 'liner'), 'New liner notes');
		const album = node(ed, 'album');
		const href = 'https://plyr.fm/embed/playlist/pls_aaaaaaaaaaaaaaaaaaaaaaaa.3lcqwrgw7yy22';
		expect(ed.editCard(album, { href })).toBeUndefined();
		expect(ed.settingsOf(node(ed, 'album'))).toMatchObject({ href });
		ed.undo();
		expect(node(ed, 'album')).toEqual(album);
		ed.redo();
		expect(node(ed, 'album')).toMatchObject({
			style: { look: 'album' },
			placement: album.placement
		});
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(saved)).toEqual([]);
		const text = JSON.stringify(saved);
		for (const kept of [
			'Night Songs',
			'New liner notes',
			href.replace('/embed/', '/'),
			'"look":"album"'
		])
			expect(text).toContain(kept);
		expect(text).not.toContain(release);
	});
});
