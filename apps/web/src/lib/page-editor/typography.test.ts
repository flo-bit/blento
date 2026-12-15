import { expect, it } from 'vitest';
import { render } from 'svelte/server';
import { PAGE_HOST } from '../page/context.ts';
import ButtonView from '../page/cards/button/ButtonView.svelte';
import TextView from '../page/cards/text/TextView.svelte';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { elementOf } from './registry.ts';
import { buttonAddress } from './button-address.ts';
import { readLook } from '../page/look.ts';

it.each([
	['hello@example.test', 'mailto:hello@example.test'],
	['+1 (202) 555-0123', 'tel:+12025550123'],
	['example.test', 'https://example.test'],
	['mailto:test@example.test', 'mailto:test@example.test'],
	['tel:1234', 'tel:1234'],
	['javascript:alert(1)', undefined],
	['//example.test', undefined],
	['#section', undefined]
])('normalizes button destination %s', (value, expected) => {
	expect(buttonAddress(value)).toBe(expected);
});

it.each(['text', 'button'])('keeps %s settings and look through history and save', async (kind) => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const repo = new FakeRepo(did);
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('bento');
	const settings =
		kind === 'text'
			? {
					text: '**Hello**\n\n`<script>`',
					textAlign: 'right',
					verticalAlign: 'bottom',
					textSize: 2
				}
			: { text: 'Hello', href: 'mailto:studio@example.test' };
	const look = kind === 'text' ? 'display' : 'outline';
	const result = ed.addElement(elementOf(kind)!, settings);
	if ('error' in result) throw new Error(result.error);
	const node = () => ed.find(result.id)!.node;
	ed.setLook(node(), look);
	ed.undo();
	expect(readLook(kind, node().style)).toBe('auto');
	ed.redo();
	expect(readLook(kind, node().style)).toBe(look);
	const patch =
		kind === 'text' ? { text: settings.text + '!' } : { description: 'Email the studio' };
	expect(ed.editCard(node(), { ...ed.settingsOf(node()), ...patch })).toBeUndefined();
	expect(ed.settingsOf(node())).toMatchObject({ ...settings, ...patch });
	if (kind === 'button') {
		expect(
			ed.editCard(node(), { ...ed.settingsOf(node()), text: 'Write', href: 'tel:+12025550123' })
		).toBeUndefined();
		expect(node().content).toMatchObject({
			title: 'Write',
			uri: 'tel:+12025550123',
			description: 'Email the studio'
		});
	}
	expect((await ed.core.save()).error).toBeFalsy();
	const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
	expect(validateRecord(saved)).toEqual([]);
	expect(JSON.stringify(saved)).toContain(`"look":"${look}"`);
	if (kind === 'button') expect(JSON.stringify(saved)).toContain('Email the studio');
});

it('keeps code literal and preserves rich display markup without running scripts', () => {
	const draw = (look: string) =>
		render(TextView, {
			props: {
				node: { id: 'words', kind: 'leaf' },
				editing: false,
				live: undefined,
				data: { settings: { look, text: '**Hello**\n\n<script>alert(1)</script>' } }
			}
		}).body;
	expect(draw('code')).toContain('&lt;script');
	expect(draw('display')).toContain('<strong>Hello</strong>');
	expect(draw('display')).not.toContain('<script>');
});

it.each([undefined, 'list'])('keeps button navigation safe in grid and list (%s)', (rowId) => {
	const draw = (href: string) =>
		render(ButtonView, {
			props: { rowId, data: { settings: { href, text: 'Go' } } },
			context: new Map([[PAGE_HOST, {}]])
		}).body;
	expect(draw('#login')).toContain('<button');
	expect(draw('#section')).toContain('href="#section"');
	expect(draw('/next')).not.toContain('_blank');
	expect(draw('mailto:a@example.test')).not.toContain('_blank');
	expect(draw('tel:+12025550123')).not.toContain('_blank');
	expect(draw('https://example.test')).toContain('target="_blank" rel="noopener noreferrer"');
	expect(draw('javascript:alert(1)')).not.toContain('href=');
});
