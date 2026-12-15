import { expect, it } from 'vitest';
import { render } from 'svelte/server';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { PAGE_HOST } from '../page/context.ts';
import ButtonView from '../page/cards/button/ButtonView.svelte';
import { buttonLooks } from '../page/cards/button/looks.ts';
import { readLook } from '../page/look.ts';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { elementOf } from './registry.ts';
import { cardOf, duplicateCard } from './compose.ts';

const settings = {
	text: 'Print shop',
	description: 'Open on Fridays',
	href: 'https://example.test/shop'
};
const draw = (look: string, rowId?: string, href = settings.href) =>
	render(ButtonView, {
		props: { rowId, data: { settings: { ...settings, look, href } } },
		context: new Map([[PAGE_HOST, {}]])
	}).body;
it.each([undefined, 'list'])(
	'renders every standalone design as a single safe action in %s',
	(rowId) => {
		for (const look of Object.keys(buttonLooks)) {
			const html = draw(look, rowId);
			expect(html).toContain(`data-action="${look}"`);
			expect(html.match(/<a /g)).toHaveLength(1);
			expect(html).toContain('target="_blank" rel="noopener noreferrer"');
			expect(html).toContain(settings.description);
			expect(html).not.toContain('button-label');
			expect(html.includes('<svg')).toBe(
				['split', 'arrow-row', 'billboard', 'index'].includes(look)
			);
			if (rowId) expect(html).toContain('id="list"');
		}
		expect(draw('pill', rowId, '#login')).toContain('<button');
		expect(draw('pill', rowId, 'javascript:alert(1)')).not.toContain('href=');
		for (const href of ['#section', '/next', 'mailto:a@example.test', 'tel:+12025550123']) {
			const html = draw('pill', rowId, href);
			expect(html).toContain(`href="${href}"`);
			expect(html).not.toContain('_blank');
		}
		for (const look of ['auto', 'filled', 'outline', 'minimal', 'future']) {
			const html = draw(look, rowId);
			expect(html).not.toContain('button-stage');
			expect(html).toContain(`data-action="${look === 'future' ? 'auto' : look}"`);
		}
	}
);

it.each(['bento', 'links'] as const)(
	'copies, restores and writes button Looks on %s',
	async (kind) => {
		const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
		const repo = new FakeRepo(did);
		const host = repo.host();
		host.drafts = memoryDraftStore();
		const open = () => {
			const doc = blankDocument(did, '3lcqwrgw7yy22');
			return new EditorState(openEditor(host, doc), async () => doc);
		};
		const ed = open();
		ed.start(kind);
		const result = ed.addElement(elementOf('button')!, settings);
		if ('error' in result) throw new Error(result.error);
		const node = () => ed.find(result.id)!.node;
		// The creation dialog takes a title and destination; secondary text is set in Settings.
		expect(ed.editCard(node(), settings)).toBeUndefined();
		ed.setCardColor(node(), 'violet');
		for (const id of Object.keys(buttonLooks)) {
			const before = node().style;
			ed.setLook(node(), id);
			ed.undo();
			expect(node().style).toEqual(before);
			ed.redo();
			expect(readLook('button', node().style)).toBe(id);
		}
		const copy = duplicateCard(ed, cardOf(ed, result.id)!)!;
		await ed.core.drafts.flush();
		const restored = open();
		await restored.restoreDrafts();
		const other = restored.find(copy)!.node;
		expect(other.style).toEqual(node().style);
		expect(other.style?.color).toBeTruthy();
		expect(restored.settingsOf(other)).toMatchObject(settings);
		expect((await restored.core.save()).error).toBeFalsy();
		const saved = repo.records.get(`page.atmo.page/${restored.open}`)!.value;
		expect(validateRecord(saved)).toEqual([]);
		expect(JSON.stringify(saved).match(/"look":"stamp"/g)).toHaveLength(2);
	}
);
