import { expect, it } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { validateRecord } from '@atmo-dev/kit/page';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { elementOf } from './registry.ts';
import { leafOf } from './bridge.ts';
import { pinFrom } from '../page/cards/atlas/location.ts';

it.each(['auto', 'watercolor', 'standard'])(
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

it('keeps new maps inheriting and edits style and pin in one undo step', async () => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const repo = new FakeRepo(did);
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('bento');
	const pin = { lat: '52.517', lon: '13.39', zoom: 11 };
	const added = ed.addElement(elementOf('mapLocation')!, pin);
	if ('error' in added) throw Error(added.error);
	const node = () => ed.find(added.id)!.node;
	const prior = { ...node(), style: { surface: 'base' as const } };
	const look = (map = node()) =>
		leafOf(map, ed.doc, undefined, undefined, false, ed.page.value.theme)?.item.cardData.look ??
		'auto';
	expect(node().style).not.toHaveProperty('look');
	expect(look()).toBe('watercolor');
	expect(look(prior)).toBe('auto');
	ed.setDefaultLook('site', 'mapLocation', 'standard');
	expect(look()).toBe('standard');
	ed.setDefaultLook('page', 'mapLocation', 'watercolor');
	expect(look()).toBe('watercolor');
	expect(look(prior)).toBe('watercolor');
	ed.setDefaultLook('page', 'mapLocation', 'auto');
	expect(look()).toBe('auto');
	ed.setDefaultLook('page', 'mapLocation');
	expect(look()).toBe('standard');
	ed.setDefaultLook('site', 'mapLocation');
	expect(look()).toBe('watercolor');
	expect(ed.editCard(node(), { ...pin, lat: 'invalid', look: 'standard' })).toBeTruthy();
	expect(look()).toBe('watercolor');
	const moved = { ...pin, zoom: 13, lon: '13.2', look: 'standard' };
	expect(ed.editCard(node(), moved)).toBeUndefined();
	expect(look()).toBe('standard');
	expect(node().content).toMatchObject({ longitude: '13.2', zoom: 13 });
	ed.undo();
	expect(look()).toBe('watercolor');
	expect(node().content).toMatchObject({ longitude: '13.39', zoom: 11 });
	ed.redo();
	expect(look()).toBe('standard');
	expect(ed.editCard(node(), { ...moved, look: undefined })).toBeUndefined();
	expect(look()).toBe('watercolor');
	expect(node().style).not.toHaveProperty('look');
	expect((await ed.core.save()).error).toBeFalsy();
	const saved = repo.get('page.atmo.page', ed.open)!;
	expect(validateRecord(saved)).toEqual([]);
	expect(JSON.stringify(saved)).toContain('"mapDefault":"watercolor"');
});

it('does not substitute a location and accepts zero coordinates and zoom', () => {
	expect(pinFrom({})).toBeUndefined();
	expect(pinFrom({ lat: '', lon: '12' })).toBeUndefined();
	expect(pinFrom({ lat: '0', lon: '0', zoom: 0 })).toMatchObject({ lat: '0', lon: '0', zoom: 0 });
});
