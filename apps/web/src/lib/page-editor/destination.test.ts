import { describe, expect, it } from 'vitest';
import { pageIssues, validateRecord } from '@atmo-dev/kit/page';
import { FakeRepo, pageUri } from '@atmo-dev/kit/page-editor/core';
import { newGuest } from './guest.ts';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { elements } from './registry.ts';
import {
	canvasLink,
	destinationLabel,
	isPageLink,
	pageChoices,
	readDestination
} from './destination.ts';

function editor() {
	const doc = newGuest();
	const repo = new FakeRepo(doc.did);
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('links', 'pink', ['https://example.org']);
	return Object.assign(ed, { repo });
}
const element = (cardType: string) => elements.find((entry) => entry.type.cardType === cardType)!;
const uriOf = (ed: EditorState, id: string) =>
	(ed.find(id)!.node.content as { uri?: string } | undefined)?.uri;

describe('Link destinations', () => {
	it('adds and edits a button that points at a page record, in one undo step each', () => {
		const ed = editor();
		const home = ed.open;
		const key = ed.addPage('Work')!;
		ed.openPage(home);
		const target = pageUri(ed.doc, key);
		expect(pageChoices(ed).map((page) => page.title)).toEqual(['Work']);
		expect(readDestination(ed, target)).toBe(target);
		expect(readDestination(ed, `at://${ed.did}/page.atmo.page/missing`)).toBeUndefined();

		const added = ed.addElement(element('button'), { href: target, text: 'See work' });
		expect('id' in added).toBe(true);
		const id = (added as { id: string }).id;
		expect(uriOf(ed, id)).toBe(target);
		expect(ed.settingsOf(ed.find(id)!.node).text).toBe('See work');

		// Back to an address and to the page again: the text survives.
		expect(ed.editCard(ed.find(id)!.node, { text: 'See work', href: 'example.org' })).toBe(
			undefined
		);
		expect(uriOf(ed, id)).toBe('https://example.org');
		ed.undo();
		expect(uriOf(ed, id)).toBe(target);
		// Text edits keep the page link.
		expect(ed.editCard(ed.find(id)!.node, { text: 'Work', href: target })).toBe(undefined);
		expect(uriOf(ed, id)).toBe(target);
		expect(ed.settingsOf(ed.find(id)!.node).text).toBe('Work');
		ed.undo();
		ed.undo();
		expect(ed.find(id)).toBeUndefined();
		ed.redo();
		expect(uriOf(ed, id)).toBe(target);
	});

	it('follows renames and new paths, and saves a valid page', async () => {
		const ed = editor();
		const home = ed.open;
		const key = ed.addPage('Work')!;
		ed.openPage(home);
		const target = pageUri(ed.doc, key);
		const id = (ed.addElement(element('link'), { href: target }) as { id: string }).id;
		expect(uriOf(ed, id)).toBe(target);
		const page = ed.doc.pages.find((entry) => entry.rkey === key)!;
		ed.rename(page, 'Projects');
		ed.setPath(
			ed.doc.pages.find((entry) => entry.rkey === key)!,
			'portfolio'
		);
		expect(uriOf(ed, id)).toBe(target);
		expect(destinationLabel(ed, target)).toBe('Projects');
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const saved = ed.repo.records.get(`page.atmo.page/${home}`)!.value;
		expect(validateRecord(saved)).toEqual([]);
		expect(pageIssues(saved, ed.did)).toEqual([]);
		expect(JSON.stringify(saved)).toContain(target);
		const data: Record<string, unknown> = { href: target };
		canvasLink(ed.did, data, () => 'Projects');
		expect(data).toEqual({ href: `#page=${key}`, domain: 'Projects' });
	});

	it('keeps external addresses, mailboxes and other sites as they are', () => {
		const ed = editor();
		expect(readDestination(ed, 'example.org')).toBe('https://example.org');
		expect(readDestination(ed, 'me@example.org', { button: true })).toBe('mailto:me@example.org');
		expect(isPageLink(ed.did, 'at://did:plc:other/page.atmo.page/x')).toBe(false);
		const data: Record<string, unknown> = { href: 'https://example.org' };
		canvasLink(ed.did, data, () => 'x');
		expect(data).toEqual({ href: 'https://example.org' });
	});
});
