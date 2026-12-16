import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { kindOf, openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { imageRatios, readFrame } from '#lib/page/image-frame.ts';
import { essay } from './preview-essay.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const cid = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku';
const file = (path: string) => new URL(`../../../../${path}`, import.meta.url);

/** The essay in the real editor. An uploaded blob's CID stands in for the preview's media keys. */
function open() {
	const repo = new FakeRepo(did);
	repo.blobs.set(cid, { bytes: new Uint8Array([1]), mimeType: 'image/webp' });
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const sections = JSON.parse(
		JSON.stringify(essay(), (_, value) => (value?.$link ? { $link: cid } : value))
	);
	doc.pages[0].value = { ...doc.pages[0].value, sections };
	return { repo, ed: new EditorState(openEditor(repo.host(), doc), async () => doc) };
}
const node = (ed: EditorState, id: string) => ed.find(`preview-${id}`)!.node;

/** How far down each untouched photo its horizon is, measured on the local files. */
const horizons: Record<string, number> = {
	'preview-headland': 0.417,
	'preview-shallows': 0.488,
	'preview-dunes': 0.38,
	'preview-sunset': 0.516
};

describe('Photo essay in the editor', () => {
	it('opens as ordinary sections with ids of their own', () => {
		const { ed } = open();
		expect(ed.content.map((section) => [section.id, kindOf(section)])).toEqual([
			['preview-opening', 'hero'],
			['preview-plates', 'gallery'],
			['preview-field-note', 'split']
		]);
		const ids = JSON.stringify(essay()).match(/"id":"[^"]+"/g)!;
		expect(new Set(ids).size).toBe(ids.length);
		expect(essay()).toEqual(essay());
	});

	it('keeps one horizon through the numbered plates', () => {
		const plates = essay().find(({ id }) => id === 'preview-plates')!.children!;
		expect(plates.map((plate) => (plate as { label?: string }).label?.slice(0, 2))).toEqual([
			'01',
			'02',
			'03',
			'04'
		]);
		for (const plate of plates) {
			const { ratio, y, zoom } = readFrame(plate.style);
			expect(imageRatios[ratio]).toBe(0);
			const line = y / 1000 + (horizons[plate.id] - y / 1000) * (zoom / 100);
			expect(line).toBeCloseTo(0.45, 2);
		}
	});

	it('keeps the sample credits in the source notes, not in someone’s new site', () => {
		const text = JSON.stringify(essay('https://local.test'));
		expect(text.match(/https?:\/\/[^)"]+/g)).toEqual(['https://local.test/edit/try']);
		const doc = readFileSync(file('../../docs/homepage-essay-credits.md'), 'utf8');
		expect(doc.match(/https:\/\/unsplash\.com\/photos\//g)).toHaveLength(6);
		for (const [, photo] of text.matchAll(/"\$link":"([^"]+)"/g))
			expect(doc).toContain(`${photo}.webp`);
	});

	it('only styles this layout', () => {
		const css = readFileSync(file('src/lib/home/iterations/preview-essay.css'), 'utf8');
		const top = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/^[^\s}].*\{$/gm);
		expect(top).toEqual(["[data-atmo-site='home-preview'][data-layout-preview='essay'] {"]);
	});

	it('keeps changed words, crops and order through a save', async () => {
		const { repo, ed } = open();
		ed.setText(node(ed, 'essay-title'), 'Northern light');
		ed.setText(node(ed, 'note-text'), 'One roll, one morning.');
		ed.setBlock(node(ed, 'plates'), { gap: 'Small' });
		ed.moveSection(node(ed, 'field-note'), -1);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();

		const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value as {
			sections: { id: string; children?: { id: string; label?: string; style?: unknown }[] }[];
		};
		expect(validateRecord(saved)).toEqual([]);
		expect(saved.sections.map(({ id }) => id).filter((id) => id.startsWith('preview-'))).toEqual([
			'preview-opening',
			'preview-field-note',
			'preview-plates'
		]);
		const text = JSON.stringify(saved);
		expect(text).toContain('Northern light');
		expect(text).toContain('One roll, one morning.');
		const before = essay()[1].children!;
		const after = saved.sections.find(({ id }) => id === 'preview-plates')!.children!;
		expect(after.map(({ id }) => id)).toEqual(before.map(({ id }) => id));
		expect(after.map(({ style }) => readFrame(style))).toEqual(
			before.map(({ style }) => readFrame(style))
		);
	});
});
