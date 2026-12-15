import { expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { grainAddress } from '../page/cards/grain/grain.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const uri = `at://${did}/social.grain.gallery/album`;

it.each(['grid', 'links', 'gallery'])(
	'uses portable Grain records and preserves captions editing a %s source',
	async (kind) => {
		const repo = new FakeRepo(did);
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		const ed = new EditorState(
			openEditor(repo.host(), doc, {
				save: { resolveHandle: async (handle) => (handle === 'alice.example' ? did : null) }
			}),
			async () => doc
		);
		ed.start('bento');
		if (kind !== 'grid') {
			ed.setSeveral(true);
			ed.addSection('links', kind === 'gallery' ? 'gallery' : undefined);
		}
		const added = ed.addFromUrl(uri);
		expect(added).toHaveProperty('id');
		const id = ed.selected!;
		const current = () => ed.find(id)!.node;
		expect(ed.typeOf(current())?.cardType).toBe('grain-gallery');
		ed.setLabel(current(), 'My caption');
		ed.setLook(current(), 'stack');
		expect(current().style).toMatchObject({ look: 'stack' });
		ed.undo();
		expect(current().style ?? {}).not.toHaveProperty('look');
		ed.redo();
		expect(current().style).toMatchObject({ look: 'stack' });
		expect(
			ed.editCard(current(), {
				...ed.settingsOf(current()),
				...grainAddress('https://grain.social/profile/ALICE.example/gallery/other')
			})
		).toBeUndefined();
		expect(current().label).toBe('My caption');
		expect(ed.doc.tasks).toContainEqual(
			expect.objectContaining({
				kind: 'resolveHandle',
				uri: 'at://alice.example/social.grain.gallery/other'
			})
		);
		ed.undo();
		expect(current().content).toMatchObject({ uri });
		ed.redo();
		expect((await ed.core.save()).error).toBeFalsy();
		const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(saved)).toEqual([]);
		expect(JSON.stringify(saved)).toContain(`at://${did}/social.grain.gallery/other`);
		expect(JSON.stringify(saved)).toContain('My caption');
		expect(JSON.stringify(saved)).toContain('"look":"stack"');
	}
);
