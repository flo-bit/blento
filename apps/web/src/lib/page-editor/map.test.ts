import { expect, it } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { validateRecord } from '@atmo-dev/kit/page';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { elementOf } from './registry.ts';
import { leafOf } from './bridge.ts';
import { pinFrom } from '../page/cards/atlas/location.ts';

it.each(['auto', 'watercolor'])(
	'keeps decimal pins, whole zoom and maps links across %s edits and repo writes',
	async (look) => {
		const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
		const repo = new FakeRepo(did);
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
		ed.start('bento');
		const pin = { lat: '52.5173885', lon: '13.3951309', name: 'Berlin', zoom: 11 };
		const added = ed.addElement(elementOf('mapLocation')!, pin);
		if ('error' in added) throw Error(added.error);
		const node = () => ed.find(added.id)!.node;
		const card = () => leafOf(node(), ed.doc, undefined, undefined)?.item.cardData;
		ed.setLook(node(), look);
		expect(card()).toMatchObject(pin);
		const next = { ...pin, lat: '52.5000000', lon: '13.4123000', zoom: 13, linkToGoogleMaps: true };
		expect(ed.editCard(node(), next)).toBeUndefined();
		expect(card()).toMatchObject(next);
		ed.undo();
		expect(card()).toMatchObject(pin);
		ed.redo();
		expect(card()).toMatchObject(next);
		expect(card().look ?? 'auto').toBe(look);
		expect((await ed.core.save()).error).toBeFalsy();
		const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(saved)).toEqual([]);
		expect(node().content).toMatchObject({
			latitude: next.lat,
			longitude: next.lon,
			zoom: 13,
			openInMaps: true
		});
		expect(JSON.stringify(saved)).toContain(JSON.stringify(node().content));
	}
);

it('does not substitute a location and accepts zero coordinates and zoom', () => {
	expect(pinFrom({})).toBeUndefined();
	expect(pinFrom({ lat: '', lon: '12' })).toBeUndefined();
	expect(pinFrom({ lat: '0', lon: '0', zoom: 0 })).toMatchObject({ lat: '0', lon: '0', zoom: 0 });
});
