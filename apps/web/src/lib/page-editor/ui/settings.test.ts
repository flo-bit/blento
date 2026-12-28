import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import { PAGE_HOST } from '../../page/context.ts';
import { controlsFor } from '../canvas/controls.ts';
import { openEditor } from '../document.ts';
import { EditorState } from '../editor.svelte.ts';
import { elements } from '../registry.ts';
import Settings from './Settings.svelte';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const context = new Map([[PAGE_HOST, { did }]]);

it('never offers an empty settings panel, or moving and copying in one', () => {
	const empty: string[] = [];
	let checked = 0;
	for (const section of ['grid', 'links'] as const)
		for (const touch of [false, true])
			for (const element of elements) {
				const doc = blankDocument(did, '3lcqwrgw7yy22');
				const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
				ed.start('bento');
				if (section === 'links') ed.addSection('links');
				const added = ed.addElement(element);
				if ('error' in added) continue;
				const node = ed.find(added.id)!.node;
				const grid = section === 'grid';
				if (!ed.cardFeed(node) && !controlsFor(ed.typeOf(node), grid, touch).settings) continue;
				checked++;
				const { body } = render(Settings, {
					context,
					props: { ed, node, touch, split: {} as never }
				});
				if (!/<(button|input|select|textarea|p)\b/.test(body))
					empty.push(`${element.type.cardType} in ${section}${touch ? ' on touch' : ''}`);
				expect(body).not.toMatch(/Destination section|Duplicate/);
			}
	expect(checked).toBeGreaterThan(20);
	expect(empty).toEqual([]);
});
