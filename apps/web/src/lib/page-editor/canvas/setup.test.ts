import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import Body from '../../atmo/view/Body.svelte';
import { PAGE_HOST } from '../../page/context.ts';
import { leafOf } from '../bridge.ts';
import { openEditor } from '../document.ts';
import { EditorState } from '../editor.svelte.ts';
import { elementOf } from '../registry.ts';
import Leaf from './Leaf.svelte';
import { controlsFor } from './controls.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const context = new Map([[PAGE_HOST, { did: 'did:example:atmo-guest' }]]);
function add(kind: string, settings?: Record<string, unknown>) {
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
	ed.start('bento');
	const added = ed.addElement(elementOf(kind)!, settings);
	if ('error' in added) throw new Error(added.error);
	const node = ed.find(added.id)!.node;
	const leaf = leafOf(node, ed.doc, undefined, undefined, true)!;
	const editor = () =>
		render(Leaf, { context, props: { ed, node, leaf, section: { kind: 'grid' } } }).body;
	const preview = () => render(Body, { context, props: { leaf } }).body;
	return { ed, editor, preview };
}

it.each([
	['vcard', 'Edit contact'],
	['countdown', 'Choose a date'],
	['fluid-text', 'Add text']
])('keeps the empty %s example out of the draft and preview', (kind, action) => {
	const { ed, editor, preview } = add(kind);
	const before = structuredClone(ed.page.value);
	const html = editor();
	expect(html).toMatch(/data-card-example[^>]*inert[^>]*aria-hidden="true"/);
	expect(html).toContain(`aria-label="${action}"`);
	expect(ed.page.value).toEqual(before);
	expect(preview()).not.toContain('data-card-example');
});

it('keeps real and unreadable contacts distinct from blank cards', () => {
	for (const vcard of ['BEGIN:VCARD\nVERSION:4.0\nFN:Ada\nEND:VCARD', 'broken']) {
		const html = add('vcard', { vcard, displayName: 'Ada' }).editor();
		expect(html).not.toContain('data-card-example');
		expect(html).toContain('Ada');
	}
});

it('gives the editor a single location and keeps map links in Preview', () => {
	const { editor, preview } = add('mapLocation', {
		lat: '52.5',
		lon: '13.4',
		name: 'Berlin',
		linkToGoogleMaps: true
	});
	const html = editor();
	expect(html.match(/Berlin/g)).toHaveLength(1);
	expect(html).toContain('aria-label="Edit location"');
	expect(html).toContain('center-action');
	expect(html).not.toContain('https://maps.google.com/');
	expect(preview()).toContain('https://maps.google.com/');
});

it.each([
	['atmochiPet', 'https://atmochi.pet'],
	['rpgActor', 'https://rpg.actor']
])('keeps %s setup outside the inert sample and only in the editor', (kind, href) => {
	const { editor, preview } = add(kind);
	const html = editor();
	expect(html).toContain(`data-owner-setup="${kind}"`);
	expect(html).toContain(`href="${href}"`);
	expect(html).toContain('ownerSetup');
	expect(preview()).not.toMatch(/data-owner-setup|ownerSetup|data-card-example/);
});

it('offers a look, not a misleading URL change, on the owner livestream', () => {
	const html = add('latestLivestream').editor();
	expect(html).toContain('aria-label="Edit look"');
	expect(html).not.toContain('Change source');
	expect(add('pinnedPost').editor()).toContain('aria-label="Change account"');
});

it.each([
	['clock', 'Change timezone'],
	['draw', 'Edit drawing']
])('centers the draggable %s action only in the editor', (kind, action) => {
	const { editor, preview } = add(kind);
	const html = editor();
	expect(html).toContain(`aria-label="${action}"`);
	expect(html).toContain('center-action');
	expect(html).toContain('data-draggable');
	expect(preview()).not.toContain('center-action');
});

it.each(['draw', 'friends', 'webtile', 'mapLocation', 'bigsocial'])(
	'has a direct action for %s',
	(kind) => {
		const controls = controlsFor(elementOf(kind)!.type, true);
		expect(controls.target || controls.replace || controls.setup || controls.source).toBeTruthy();
	}
);
