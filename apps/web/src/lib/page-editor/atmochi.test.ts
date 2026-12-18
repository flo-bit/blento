import { expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { petUri } from '../page/cards/atmochi/pet.ts';
import { toLeaf, type AnyNode } from '../page/bridge/item.ts';
import { atmochiPet } from './atmochi.ts';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { elements, registry } from './registry.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const content = { $type: 'page.atmo.content#recordRef', uri: petUri(did) };

it('is offered in the chooser and matched before the fallback link', () => {
	const element = elements.find((entry) => entry.type === atmochiPet);
	expect(element).toMatchObject({ name: 'Atmochi pet', group: 'Creative' });
	const node = { id: 'n', kind: 'leaf', content, fallback: { title: 'Atmochi pet' } } as never;
	expect(registry.match(node).type?.type).toBe('atmochiPet');
	for (const other of [
		{ ...content, uri: `at://${did}/dev.arigonzalez.atmochi.pet/3kother` },
		{ ...content, uri: `at://${did}/actor.rpg.sprite/self` },
		{ $type: 'page.atmo.content#link', uri: 'https://atmochi.pet' }
	])
		expect(atmochiPet.match({ id: 'n', kind: 'leaf', content: other } as never)).toBe(false);
});

it('round trips through the editor, a layout change, Undo and the first publish', async () => {
	const repo = new FakeRepo(did);
	const host = repo.host();
	host.cards = registry;
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(host, doc), async () => doc);
	ed.start('bento');
	const element = elements.find((entry) => entry.type === atmochiPet)!;
	expect(ed.addElement(element)).toHaveProperty('id');
	const id = ed.selected!;
	const node = () => ed.find(id)!.node;
	expect(node().content).toEqual(content);
	expect(node().fallback).toMatchObject({ title: 'Atmochi pet', uri: 'https://atmochi.pet' });
	expect(node().placement).toBeDefined();
	expect(ed.typeOf(node())).toBe(atmochiPet);
	expect(ed.nameOf(node())).toBe('Atmochi pet');

	const original = structuredClone(node().placement);
	ed.resize(node(), 3, 1);
	expect(node().placement).not.toEqual(original);
	expect(node().content).toEqual(content);
	ed.undo();
	expect(node().placement).toEqual(original);

	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	const record = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
	expect(validateRecord(record)).toEqual([]);
	// Only the reference is stored: nothing of the pet record is copied into the page.
	const stored = JSON.stringify(record);
	expect(stored).toContain(petUri(did));
	expect(stored).not.toMatch(/spriteSheet|hatchedAt|inventory/);

	// Read back as the published page reads it.
	const find = (nodes: AnyNode[]): AnyNode | undefined =>
		nodes
			.flatMap((entry) => [entry, ...(entry.children ? [find(entry.children)] : [])])
			.find((entry) => entry?.id === id) as AnyNode | undefined;
	const saved = find((record as { sections: AnyNode[] }).sections)!;
	expect(saved.content).toEqual(content);
	expect(
		toLeaf(saved, { did, todo: [], platformHex: () => undefined, detectPlatform: () => null })
	).toMatchObject({ body: { kind: 'card' }, item: { cardType: 'atmochiPet' } });
	expect(atmochiPet.read(saved as never)).toEqual({});
});
