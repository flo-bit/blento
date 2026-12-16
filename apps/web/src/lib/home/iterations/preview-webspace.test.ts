import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { kindOf, openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { design, destination } from '#lib/page-blocks/community/model.ts';
import { copy } from './preview-content.ts';
import { webspace } from './preview-webspace.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const cid = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku';

type Link = { uri: string; title: string; description: string };
const wall = () => webspace().find(({ id }) => id === 'preview-wall')!;
const links = () => wall().children!.map(({ content }) => content as unknown as Link);
const designs = () => (wall().style as { block: { designs: unknown[] } }).block.designs;

function open() {
	const repo = new FakeRepo(did);
	repo.blobs.set(cid, { bytes: new Uint8Array([1]), mimeType: 'image/webp' });
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const sections = JSON.parse(
		JSON.stringify(webspace(), (_, value) => (value?.$link ? { $link: cid } : value))
	);
	doc.pages[0].value = { ...doc.pages[0].value, sections };
	return { repo, ed: new EditorState(openEditor(repo.host(), doc), async () => doc) };
}

describe('Webspace', () => {
	it('opens as ordinary sections with stable ids', () => {
		expect(open().ed.content.map((section) => [section.id, kindOf(section)])).toEqual([
			['preview-desk', 'grid'],
			['preview-hello', 'quote'],
			['preview-wall', 'buttons']
		]);
		expect(webspace()).toEqual(webspace());
	});

	it('uses the cat window’s editable label as the only title, with no row above it', () => {
		expect(open().ed.content[0].children).toMatchObject([
			{
				id: 'preview-kitty',
				label: copy.name,
				placement: { default: { y: 0 }, wide: { y: 0 } }
			}
		]);
	});

	it('starts with the editor and links each badge to a different site', () => {
		expect(links()[0].uri).toBe('https://atmo.page/edit/try');
		const hosts = links().map(({ uri }) => new URL(uri).host);
		expect(new Set(hosts).size).toBe(6);
		for (const { uri, title, description } of links()) {
			expect(uri).toMatch(/^https:/);
			expect(destination(uri)).toBe(uri);
			// The button's own editor takes no longer label.
			expect(title.length).toBeLessThanOrEqual(22);
			expect(description).not.toBe('');
		}
	});

	it('draws every button as designed: no field falls back to a preset', () => {
		expect(designs()).toHaveLength(links().length);
		for (const [i, look] of designs().entries()) expect(design(look, i)).toEqual(look);
		expect(new Set(designs().map((look) => (look as { art: string }).art)).size).toBe(
			links().length
		);
	});

	it('keeps buttons, designs and a new label through a save', async () => {
		const { repo, ed } = open();
		const section = ed.find('preview-wall')!.node;
		const children = section.children!.map((node, i) =>
			i ? node : { ...node, content: { ...node.content, title: 'other windows' } }
		);
		expect(ed.replaceBlock({ ...section, children } as never)).toBeTruthy();
		ed.setLabel(ed.find('preview-kitty')!.node, 'My notebook');
		ed.setText(ed.find('preview-hello-text')!.node, 'The cat moved. I can type again.');
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();

		const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value as {
			sections: (typeof section)[];
		};
		expect(validateRecord(saved)).toEqual([]);
		expect(saved.sections[0].children).toMatchObject([
			{ id: 'preview-kitty', label: 'My notebook' }
		]);
		const stored = saved.sections.find(({ id }) => id === 'preview-wall')!;
		expect(stored.children!.map(({ content }) => (content as unknown as Link).title)).toEqual([
			'other windows',
			...links()
				.slice(1)
				.map(({ title }) => title)
		]);
		expect((stored.style as { block: { designs: unknown[] } }).block.designs).toEqual(designs());
		expect(JSON.stringify(saved)).toContain('The cat moved.');
	});
});
