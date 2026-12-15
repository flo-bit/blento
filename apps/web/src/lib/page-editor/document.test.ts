import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EditorState } from './editor.svelte.ts';
import { elementOf, fits } from './registry.ts';
import { validateRecord } from '@atmo-dev/kit/page';
import {
	applyCalls,
	FakeRepo,
	childrenOf,
	type PageDocument
} from '@atmo-dev/kit/page-editor/core';
import {
	openEditor,
	cellOf,
	contentOf,
	isHeading,
	kindOf,
	sectionName,
	sectionsOf,
	unlabelCalls
} from './document.ts';

const did = 'did:plc:fixture';
const grid = (label?: string) => ({
	id: 'grid',
	kind: 'container',
	preset: 'grid',
	...(label ? { label } : {}),
	layout: {
		$type: 'page.atmo.layout#grid',
		default: { columns: 8 },
		wide: { columns: 8 },
		rows: 'square'
	},
	children: [
		{
			id: 'a',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#text', text: 'Hi', format: 'markdown' },
			placement: {
				$type: 'page.atmo.placement#gridCell',
				default: { x: 0, y: 0, width: 4, height: 4 },
				wide: { x: 2, y: 1, width: 2, height: 2 }
			}
		}
	]
});

function docWith(sections: unknown[]): PageDocument {
	return {
		did,
		origin: 'stored',
		site: {
			cid: 'bafysite',
			value: {
				$type: 'page.atmo.site',
				home: `at://${did}/page.atmo.page/3kpage`
			} as PageDocument['site']['value']
		},
		pages: [
			{
				rkey: '3kpage',
				cid: 'bafypage',
				value: {
					$type: 'page.atmo.page',
					site: `at://${did}/page.atmo.site/self`,
					path: '/',
					sections
				} as PageDocument['pages'][number]['value']
			}
		],
		tasks: [],
		deleted: []
	};
}

describe('section-aware insertion', () => {
	function editor() {
		const doc = docWith([grid()]);
		return new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
	}

	it('narrow grids edit phone cells without switching other sections or rewriting the wide layout', () => {
		const ed = editor();
		const other = ed.addSection('grid')!;
		const original = cellOf(ed.find('a')!.node, 'wide');
		ed.setSectionLook(ed.find('grid')!.node, { width: 'narrow' });
		expect(ed.gridArrangement(ed.find('grid')!.node)).toBe('default');
		expect(ed.gridArrangement(ed.find(other)!.node)).toBe('wide');
		ed.resize(ed.find('a')!.node, 8, 4);
		expect(cellOf(ed.find('a')!.node, 'default').width).toBe(8);
		expect(cellOf(ed.find('a')!.node, 'wide')).toEqual(original);
		ed.undo();
		expect(cellOf(ed.find('a')!.node, 'default').width).toBe(4);
		ed.setSectionLook(ed.find('grid')!.node, { width: 'normal' });
		expect(ed.gridArrangement(ed.find('grid')!.node)).toBe('wide');
		expect(cellOf(ed.find('a')!.node, 'wide')).toEqual(original);
	});

	it('uses the picked section for both the chooser and insertion, falling back to plain links', () => {
		const ed = editor();
		const links = ed.addSection('links');
		ed.currentId = 'grid';
		const url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
		expect(ed.detect(url)?.element.type.cardType).toBe('youtubeVideo');
		ed.slot = { section: links, x: 0, y: 0, width: 1, height: 1 };
		expect(ed.fitting.map((entry) => entry.type.type)).toEqual([
			'link',
			'text',
			'image',
			'button',
			'section',
			'clock',
			'countdown',
			'vcard',
			'grain-gallery',
			'bigsocial',
			'social-icons',
			'webtile'
		]);
		expect(ed.addFromUrl(url)).toHaveProperty('id');
		expect(ed.typeOf(ed.selectedNode!)?.cardType).toBe('link');
		expect(ed.find(ed.selected!)?.parent?.id).toBe(links);
		expect(ed.addElement(elementOf('youtubeVideo')!, { href: url })).toHaveProperty('error');
		expect(ed.section?.children).toHaveLength(1);
	});

	it('refuses incompatible layout changes without dropping placements or children', () => {
		const ed = editor();
		expect(ed.addElement(elementOf('statusphere')!)).toHaveProperty('id');
		const before = structuredClone(ed.page.value);
		ed.setLayout(ed.section!, 'links');
		expect(ed.page.value).toEqual(before);
		expect(fits('grid')).toBe(true);
		expect(fits('links')).toBe(false);
		expect(fits('text', elementOf('text'))).toBe(false);
	});
});

describe('section labels become Heading elements', () => {
	it('a labelled grid gets a Heading on top and its cards move down', () => {
		const doc = docWith([grid('Selected work')]);
		const calls = unlabelCalls(doc);
		const { doc: next, failed } = applyCalls(doc, calls);
		expect(failed).toBeUndefined();
		const section = sectionsOf(next.pages[0])[0];
		expect(section.label).toBeUndefined();
		const [heading, card] = childrenOf(section);
		expect(isHeading(heading)).toBe(true);
		expect(heading.content).toMatchObject({ text: 'Selected work', format: 'plain' });
		expect(cellOf(heading, 'wide')).toEqual({ x: 0, y: 0, width: 8, height: 1 });
		expect(cellOf(card, 'wide')).toEqual({ x: 2, y: 2, width: 2, height: 2 });
		expect(cellOf(card, 'default')).toEqual({ x: 0, y: 2, width: 4, height: 4 });
		expect(sectionName(section)).toBe('Selected work');
		expect(validateRecord(next.pages[0].value)).toEqual([]);
	});

	it('opens converted, not as an undo step, and dirty', async () => {
		const doc = docWith([grid('Selected work')]);
		const repo = new FakeRepo(did);
		const editor = openEditor(repo.host(), doc);
		expect(sectionsOf(editor.get().doc.pages[0])[0].label).toBeUndefined();
		expect(editor.get().canUndo).toBe(false);
		await editor.refreshWritable();
		expect(editor.get().dirty).toBe(true);
	});

	it('a links column gets a Heading as its first row', () => {
		const doc = docWith([
			{
				id: 'links',
				kind: 'container',
				label: 'Get in touch',
				layout: { $type: 'page.atmo.layout#flow' },
				children: [
					{
						id: 'l1',
						kind: 'leaf',
						content: { $type: 'page.atmo.content#link', uri: 'https://example.com' }
					}
				]
			}
		]);
		const { doc: next } = applyCalls(doc, unlabelCalls(doc));
		const section = sectionsOf(next.pages[0])[0];
		expect(section.label).toBeUndefined();
		expect(childrenOf(section).map((child) => child.id)).toEqual(['links-heading', 'l1']);
		expect(childrenOf(section)[0].placement).toBeUndefined();
	});

	it('a labelled list keeps its label: it is the published heading above the list', async () => {
		const list = {
			id: 'posts',
			kind: 'container',
			label: 'On Bluesky',
			layout: { $type: 'page.atmo.layout#flow' },
			inputs: [
				{
					name: 'main',
					source: { $type: 'page.atmo.source#repoRecords', collection: 'site.standard.document' }
				}
			],
			generatedChildren: { input: 'main', binding: { $type: 'page.atmo.binding#documents' } }
		};
		const doc = docWith([grid(), list]);
		expect(kindOf(list as never)).toBe('list');
		expect(unlabelCalls(doc)).toEqual([]);
		// Opened and published without edits: nothing is written, the label stays.
		const repo = new FakeRepo(did);
		repo.seed('page.atmo.site', 'self', doc.site.value as never);
		const cid = repo.seed('page.atmo.page', '3kpage', doc.pages[0].value as never);
		const stored = {
			...doc,
			site: { ...doc.site, cid: repo.records.get('page.atmo.site/self')!.cid },
			pages: [{ ...doc.pages[0], cid }]
		};
		const editor = openEditor(repo.host(), stored);
		await editor.refreshWritable();
		expect(editor.get().dirty).toBe(false);
		expect(sectionsOf(editor.get().doc.pages[0])[1].label).toBe('On Bluesky');
		expect(sectionName(sectionsOf(editor.get().doc.pages[0])[1])).toBe('On Bluesky');
	});

	it('a labelled text section keeps its label', () => {
		const text = {
			id: 'about',
			kind: 'leaf',
			preset: 'text',
			label: 'About us',
			content: { $type: 'page.atmo.content#text', text: 'We make maps.', format: 'markdown' }
		};
		const doc = docWith([text]);
		expect(kindOf(text as never)).toBe('text');
		expect(unlabelCalls(doc)).toEqual([]);
	});

	it('a converted legacy site keeps its labels (never shown; first save = migrate())', () => {
		const doc = { ...docWith([grid('Selected work')]), origin: 'legacy' as const };
		expect(unlabelCalls(doc)).toEqual([]);
	});

	it('a document without labels gives no commands (opened and saved byte-identical)', () => {
		const doc = docWith([grid()]);
		expect(unlabelCalls(doc)).toEqual([]);
	});

	it('the kit fixtures: converted pages validate, and the save writes only those', async () => {
		const require = createRequire(import.meta.url);
		for (const name of ['bento', 'sections', 'multipage', 'linktree']) {
			const bundle = JSON.parse(
				readFileSync(require.resolve(`@atmo-dev/kit/page/fixtures/${name}/bundle.json`), 'utf8')
			) as {
				did: string;
				blobs: Record<string, string>;
				records: { uri: string; value: Record<string, unknown> }[];
			};
			const repo = new FakeRepo(bundle.did);
			for (const file of Object.values(bundle.blobs ?? {})) {
				const path = require.resolve(`@atmo-dev/kit/page/fixtures/${name}/${file}`);
				const type = file.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
				repo.seedBlob(new Uint8Array(readFileSync(path)), type);
			}
			for (const record of bundle.records) {
				const [, , , collection, rkey] = record.uri.split('/');
				repo.seed(collection, rkey, record.value);
			}
			const site = repo.get('page.atmo.site', 'self') as PageDocument['site']['value'];
			const pages = bundle.records
				.filter((record) => record.uri.includes('/page.atmo.page/'))
				.map((record) => {
					const rkey = record.uri.split('/').pop()!;
					return {
						rkey,
						cid: repo.records.get(`page.atmo.page/${rkey}`)!.cid,
						value: structuredClone(record.value) as PageDocument['pages'][number]['value']
					};
				});
			const doc: PageDocument = {
				did: bundle.did,
				origin: 'stored',
				site: { cid: repo.records.get('page.atmo.site/self')!.cid, value: structuredClone(site) },
				pages,
				tasks: [],
				deleted: []
			};
			const labelled = pages.filter((page) =>
				sectionsOf(page).some(
					(node) =>
						typeof node.label === 'string' &&
						node.label &&
						(kindOf(node) === 'grid' || kindOf(node) === 'links')
				)
			);
			const editor = openEditor(repo.host(), doc);
			await editor.refreshWritable();
			const after = editor.get().doc;
			for (const page of after.pages) {
				for (const section of contentOf(page)) {
					// Only grids and links columns give their label to a Heading element.
					if (section.label) expect(['grid', 'links']).not.toContain(kindOf(section));
				}
			}
			const before = new Map([...repo.records].map(([key, entry]) => [key, entry.cid]));
			const result = await editor.save();
			expect(result.error).toBeUndefined();
			const written = new Set(result.written.map((uri) => uri.split('/').pop()));
			// Only pages that had a label are written; the site and the rest stay byte-identical.
			for (const page of pages) {
				const changed = labelled.includes(page);
				expect(written.has(page.rkey)).toBe(changed);
				if (!changed)
					expect(repo.records.get(`page.atmo.page/${page.rkey}`)!.cid).toBe(
						before.get(`page.atmo.page/${page.rkey}`)
					);
			}
			expect(written.has('self')).toBe(false);
			// Published headings v3 does not move are kept as stored (sections fixture: a grid of its own
			// layout and two labelled lists); the links column's became a Heading element.
			if (name === 'sections') {
				const stored = [...repo.records.entries()]
					.filter(([key]) => key.startsWith('page.atmo.page/'))
					.flatMap(([, entry]) => (entry.value.sections as { label?: string }[]) ?? []);
				expect(stored.map((node) => node.label).filter(Boolean)).toEqual([
					'Selected work',
					'On Bluesky',
					'Field notes'
				]);
			}
		}
	});
});
