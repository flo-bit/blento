import { expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { toLeaf, type AnyNode } from '../page/bridge/item.ts';
import { forMyActivity, forMyWeek } from './for-my.ts';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { elements, registry } from './registry.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const marathon = `at://${did}/space.for-my.activity/3mqypbn3hxcmj`;
const latest = {
	$type: 'page.atmo.content#recordRef',
	context: { $type: 'page.atmo.source#latestRecord', collection: 'space.for-my.activity' }
};

const find = (nodes: AnyNode[], id: string): AnyNode | undefined =>
	nodes
		.flatMap((entry) => [entry, ...(entry.children ? [find(entry.children, id)] : [])])
		.find((entry) => entry?.id === id) as AnyNode | undefined;
const leaf = (node: AnyNode) =>
	toLeaf(node, { did, todo: [], platformHex: () => undefined, detectPlatform: () => null });

async function editor() {
	const repo = new FakeRepo(did);
	const host = repo.host();
	host.cards = registry;
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(host, doc), async () => doc);
	ed.start('bento');
	const publish = async () => {
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const record = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(record)).toEqual([]);
		return record as { sections: AnyNode[] };
	};
	return { ed, publish };
}

it('matches only for-my activities, the newest or one picked', () => {
	const node = (content: unknown) => ({ id: 'n', kind: 'leaf', content }) as never;
	expect(registry.match(node(latest)).type?.type).toBe('forMyActivity');
	expect(
		registry.match(node({ $type: 'page.atmo.content#recordRef', uri: marathon })).type?.type
	).toBe('forMyActivity');
	for (const other of [
		{ ...latest, context: { ...latest.context, collection: 'app.kimbia.activity' } },
		{ $type: 'page.atmo.content#recordRef', uri: `at://${did}/app.bsky.feed.post/3k` }
	])
		expect(forMyActivity.match(node(other))).toBe(false);
});

it('adds the latest activity, pins one by its record key and publishes both', async () => {
	const { ed, publish } = await editor();
	const element = elements.find((entry) => entry.type === forMyActivity)!;
	expect(element).toMatchObject({ name: 'Sport activity', group: 'Widgets', family: 'formy' });
	expect(ed.addElement(element)).toHaveProperty('id');
	const id = ed.selected!;
	const node = () => ed.find(id)!.node;
	expect(node().content).toEqual(latest);
	expect(ed.typeOf(node())).toBe(forMyActivity);

	const original = structuredClone(node().placement);
	ed.resize(node(), 3, 3);
	ed.undo();
	expect(node().placement).toEqual(original);

	expect(ed.editCard(node(), { uri: marathon })).toBeFalsy();
	expect(node().content).toEqual({ $type: 'page.atmo.content#recordRef', uri: marathon });
	expect(forMyActivity.read(node())).toEqual({ uri: marathon });

	const record = await publish();
	const saved = find(record.sections, id)!;
	expect(saved.content).toEqual({ $type: 'page.atmo.content#recordRef', uri: marathon });
	expect(leaf(saved)).toMatchObject({
		body: { kind: 'card' },
		item: { cardType: 'forMyActivity', cardData: { uri: marathon } }
	});

	// Back to the latest.
	expect(ed.editCard(ed.find(id)!.node, {})).toBeFalsy();
	const again = find((await publish()).sections, id)!;
	expect(again.content).toEqual(latest);
	expect(leaf(again)).toMatchObject({ item: { cardType: 'forMyActivity' } });
});

it('adds the week card as a list of the owner activities that reads back as itself', async () => {
	const { ed, publish } = await editor();
	const element = elements.find((entry) => entry.type === forMyWeek)!;
	expect(element).toMatchObject({ name: 'Sport week', family: 'formy' });
	expect(ed.addElement(element)).toHaveProperty('id');
	const id = ed.selected!;
	expect(ed.typeOf(ed.find(id)!.node)).toBe(forMyWeek);
	const saved = find((await publish()).sections, id)!;
	expect(saved.inputs).toEqual([
		{
			name: 'main',
			source: {
				$type: 'page.atmo.source#repoRecords',
				collection: 'space.for-my.activity',
				limit: 100
			}
		}
	]);
	expect(leaf(saved)).toMatchObject({ item: { cardType: 'forMyWeek' } });
	expect(forMyWeek.match(saved as never)).toBe(true);
});
