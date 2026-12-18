import { describe, expect, it } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { newGuest, importTrial } from './guest.ts';
import { guestProjects, validateProjects } from './projects.ts';
import { pastedAddresses } from './project-import.ts';

const owner = () => blankDocument('did:example:owner', 'home');
function editor(doc = newGuest()) {
	return new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
}
describe('local Projects sandbox', () => {
	it('keeps content and order in normal document history, even across a theme edit and reload', () => {
		const ed = editor();
		ed.start('blank');
		const projects = guestProjects(ed);
		projects.add([{ name: 'Atlas' }, { name: 'Beacon' }]);
		const [atlas, beacon] = projects.views;
		expect(projects.update(atlas.id, { description: 'Map' })).toBe(true);
		expect(projects.move(beacon.id, 0)).toBe(true);
		expect(projects.views.map((p) => p.name)).toEqual(['Beacon', 'Atlas']);
		ed.undo();
		expect(projects.views[0].description).toBe('Map');
		ed.undo();
		expect(projects.views[0]).toEqual(atlas);
		ed.undo();
		expect(projects.views).toEqual([]);
		ed.redo();
		ed.redo();
		ed.redo();
		ed.setColor('accent', 'pink');
		ed.addPage('Archive');
		expect(projects.views[0]).toEqual(beacon);
		const restored = editor(structuredClone(ed.doc));
		expect(guestProjects(restored).views).toEqual([beacon, { ...atlas, description: 'Map' }]);
	});
	it('refuses a stale deletion, failed batch, account edit or owner handoff', () => {
		const ed = editor();
		ed.start('blank');
		const projects = guestProjects(ed);
		expect(projects.add([{ name: 'OK' }, { name: '' }]).error).toBeTruthy();
		expect(projects.views).toHaveLength(0);
		projects.add([{ name: 'Atlas' }]);
		const [shown] = projects.views;
		projects.update(shown.id, { name: 'Updated' });
		expect(projects.remove(shown)).toBe(false);
		expect(projects.views[0].name).toBe('Updated');
		expect(() => guestProjects(editor(owner()))).toThrow();
		expect(() => importTrial(ed.doc, owner())).toThrow();
		expect(projects.remove(projects.views[0])).toBe(true);
		ed.undo();
		expect(projects.views[0].name).toBe('Updated');
	});
	it('rejects unreadable drafts instead of replacing their content', () => {
		const doc = newGuest();
		Object.assign(doc.site.value, { theme: { localProjects: [{ name: 'Not a local entry' }] } });
		expect(() => validateProjects(doc)).toThrow();
	});
	it('blocks an older prototype section without its separate collection', () => {
		const ed = editor();
		ed.start('blank');
		const doc = structuredClone(ed.doc);
		Object.assign(doc.pages[0].value, { sections: [{ id: 'legacy', preset: 'projects' }] });
		expect(() => importTrial(doc, owner())).toThrow();
	});
	it('recognises only batches of web addresses', () => {
		expect(pastedAddresses('alpha.example\nhttps://beta.example/path')).toEqual([
			'https://alpha.example/',
			'https://beta.example/path'
		]);
		expect(pastedAddresses('alpha.example javascript:alert(1)')).toBeNull();
	});
});
