import { expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { toLeaf, type AnyNode } from '../page/bridge/item.ts';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { pinnedPost } from './pinned.ts';
import { elements, registry } from './registry.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const other = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const ctx = { did, todo: [], platformHex: () => undefined, detectPlatform: () => null };

function editor() {
	const repo = new FakeRepo(did);
	const host = repo.host();
	host.cards = registry;
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(host, doc), async () => doc);
	ed.start('bento');
	return { ed, repo };
}
const find = (nodes: AnyNode[], id: string): AnyNode | undefined =>
	nodes
		.flatMap((entry) => [entry, ...(entry.children ? [find(entry.children, id)] : [])])
		.find((entry) => entry?.id === id) as AnyNode | undefined;

it('is offered and matched before a generic view or fallback', () => {
	const element = elements.find((entry) => entry.type === pinnedPost);
	expect(element).toMatchObject({ name: 'Pinned post', group: 'Social' });
	const node = { id: 'n', kind: 'leaf', ...pinnedPost.write({}, { did, page: 'p', node: 'n' }) };
	expect(registry.match(node as never).type?.type).toBe('pinnedPost');
	// A GitHub profile view is no pinned post.
	expect(
		pinnedPost.match({
			id: 'n',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#view', input: 'main' },
			inputs: [
				{
					name: 'main',
					source: {
						$type: 'page.atmo.source#query',
						target: { $type: 'page.atmo.source#endpoint', uri: 'https://api.atmo.tools' },
						method: 'tools.atmo.api.getGithubProfile',
						params: { user: 'ada' }
					}
				}
			]
		} as never)
	).toBe(false);
});

it('round trips through the editor, Undo and a publish, storing no post', async () => {
	const { ed, repo } = editor();
	const element = elements.find((entry) => entry.type === pinnedPost)!;
	expect(ed.addElement(element, {})).toHaveProperty('id');
	const id = ed.selected!;
	const node = () => ed.find(id)!.node;
	expect(ed.typeOf(node())).toBe(pinnedPost);
	expect(ed.nameOf(node())).toBe('Pinned post');
	expect(node().placement).toBeDefined();
	const original = structuredClone(node().placement);
	ed.resize(node(), 3, 1);
	ed.undo();
	expect(node().placement).toEqual(original);
	ed.setLabel(node(), 'Start here');
	expect(node().label).toBe('Start here');

	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	const record = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
	expect(validateRecord(record)).toEqual([]);
	const stored = JSON.stringify(record);
	expect(stored).toContain('app.bsky.actor.getProfile');
	expect(stored).toContain('page.atmo.source#ownerDid');
	expect(stored).not.toContain('app.bsky.feed.post');
	const saved = find((record as { sections: AnyNode[] }).sections, id)!;
	expect(toLeaf(saved, ctx)?.item).toMatchObject({
		cardType: 'pinnedPost',
		cardData: { label: 'Start here' }
	});
	expect(pinnedPost.read(saved as never)).toEqual({});
});

it("keeps another account's pin as that account's", async () => {
	const { ed, repo } = editor();
	const element = elements.find((entry) => entry.type === pinnedPost)!;
	ed.addElement(element, { did: other });
	const id = ed.selected!;
	expect(pinnedPost.read(ed.find(id)!.node)).toEqual({ did: other });
	expect(ed.editCard(ed.find(id)!.node, {})).toBeUndefined();
	expect(pinnedPost.read(ed.find(id)!.node)).toEqual({});
	expect(ed.editCard(ed.find(id)!.node, { did: other })).toBeUndefined();
	expect(pinnedPost.read(ed.find(id)!.node)).toEqual({ did: other });
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	const record = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
	const saved = find((record as { sections: AnyNode[] }).sections, id)!;
	expect(toLeaf(saved, ctx)?.item.cardData).toMatchObject({ did: other });
	expect(saved.fallback).toMatchObject({ uri: `https://bsky.app/profile/${other}` });
});
