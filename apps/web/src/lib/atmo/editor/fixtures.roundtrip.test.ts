/**
 * The Links, Sections and Multipage fixtures of `@blento/atmo-page` through the editor: opened as
 * the editor opens a stored site (cards, settings, the section stack and every section editor's
 * reading), committed and saved without edits. Nothing may be written, and the records must be
 * byte for byte as stored. Then one edit per section kind changes that node only.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateRecord } from '@blento/atmo-page';
// The card registry first: its modules import each other.
import '#lib/cards/index.ts';
import { detectPlatform, platformsData } from '#lib/cards/social/BigSocialCard/index.ts';
import type { AnyNode } from '../item.ts';
import { FakeRepo } from '../write/fake-repo.ts';
import { markStored, saveSite } from '../write/save.ts';
import { NodeCard, PageCards, type CardContext } from './document.svelte.ts';
import { findLink, isLink, linkFields, lookOf, moveLink, setFields } from './links.ts';
import { readList, setView } from './lists.ts';
import { pageKind, prepare, sectionKind, setPageKind } from './stack.ts';
import { readText, writeText } from './text.ts';
import { PAGE, SITE, readSettings, sectionsOf, writeSettings, type EditorDoc } from './tree.ts';

type Data = Record<string, unknown>;
interface Bundle {
	did: string;
	blobs?: Record<string, string>;
	records: { uri: string; value: Data }[];
}

const root = new URL('../../../../../../packages/atmo-page/fixtures/', import.meta.url);
const bundle = (name: string): Bundle =>
	JSON.parse(readFileSync(new URL(`${name}/bundle.json`, root), 'utf8'));

/** A repository holding the bundle's records, and the editor's document as `loadDoc` builds it. */
function load(name: string) {
	const { did, records, blobs } = bundle(name);
	const repo = new FakeRepo(did);
	for (const [cid, file] of Object.entries(blobs ?? {})) {
		repo.blobs.set(cid, {
			bytes: new Uint8Array(readFileSync(new URL(`${name}/${file}`, root))),
			mimeType: 'image/png'
		});
	}
	const cids = new Map<string, string>();
	for (const { uri, value } of records) {
		const [, , , collection, rkey] = uri.split('/');
		cids.set(uri, repo.seed(collection, rkey, value));
	}
	const site = records.find((record) => record.uri.endsWith(`/${SITE}/self`))!;
	const home = String(site.value.home);
	const pages = records
		.filter((record) => record.uri.includes(`/${PAGE}/`))
		.sort((a, b) => Number(b.uri === home) - Number(a.uri === home))
		.map((record) => {
			const rkey = record.uri.slice(record.uri.lastIndexOf('/') + 1);
			return { rkey, key: rkey, cid: cids.get(record.uri)!, value: structuredClone(record.value) };
		});
	const doc: EditorDoc = {
		did,
		migrated: true,
		site: { cid: cids.get(site.uri)!, value: structuredClone(site.value) },
		pages,
		todo: []
	};
	return { did, repo, doc, records };
}

const ctx = (did: string): CardContext => ({
	did,
	platformHex: (platform) => platformsData[platform]?.hex,
	detectPlatform,
	known: () => true
});

/** Everything the editor does on open, for every page: as the editor opens each one. */
function open(doc: EditorDoc) {
	for (const page of doc.pages) {
		prepare(page.value);
		const cards = new PageCards(doc, page, ctx(doc.did));
		const opened = cards.open();
		cards.commit(opened);
		const settings = readSettings(doc, page);
		writeSettings(doc, page, { ...settings }, settings);
		for (const node of sectionsOf(page.value)) {
			const kind = sectionKind(node);
			if (kind === 'text') writeText(node, readText(node));
			if (kind === 'list') readList(node);
			if (kind === 'links') {
				for (const child of node.children ?? []) {
					if (isLink(child)) setFields(child, linkFields(child), detectPlatform);
				}
			}
		}
	}
}

const stored = (repo: FakeRepo, uri: string) => {
	const [, , , collection, rkey] = uri.split('/');
	return repo.get(collection, rkey);
};

describe('the Links, Sections and Multipage fixtures in the editor', () => {
	for (const name of ['linktree', 'sections', 'multipage']) {
		it(`${name}: opened and saved without edits, every record is as stored`, async () => {
			const { repo, doc, records } = load(name);
			markStored(doc);
			open(doc);
			const before = JSON.stringify(records.map((record) => stored(repo, record.uri)));
			const result = await saveSite(doc, repo);
			expect(result.written).toEqual([]);
			expect(repo.log.filter((call) => call.startsWith('putRecord'))).toEqual([]);
			expect(JSON.stringify(records.map((record) => stored(repo, record.uri)))).toBe(before);
			// And what the editor holds is what is stored.
			for (const page of doc.pages) {
				expect(JSON.stringify(page.value)).toBe(
					JSON.stringify(records.find((record) => record.uri.endsWith(`/${page.rkey}`))!.value)
				);
			}
		});
	}

	it('linktree: reordering and editing one link changes that column only', async () => {
		const { repo, doc } = load('linktree');
		markStored(doc);
		open(doc);
		const page = doc.pages[0];
		const column = sectionsOf(page.value).find((node) => sectionKind(node) === 'links')!;
		const before = structuredClone(column.children!);
		moveLink(column, 'press', { index: 0 });
		setFields(findLink(column, 'shop')!, { title: 'Prints' }, detectPlatform);
		moveLink(column, 'youtube', { by: -2 });
		const result = await saveSite(doc, repo);
		expect(result.written).toEqual([`at://${doc.did}/${PAGE}/${page.rkey}`]);
		const saved = repo.get(PAGE, page.rkey)!;
		const links = (saved.sections as AnyNode[]).find((node) => node.id === 'links')!;
		expect(links.children!.map((node) => node.id)).toEqual([
			'press',
			'shop',
			'commissions',
			'newsletter',
			'signup',
			'confetti',
			'contact',
			'socials'
		]);
		// The unknown nodes are as they were.
		for (const id of ['signup', 'confetti', 'contact']) {
			expect(links.children!.find((node) => node.id === id)).toEqual(
				before.find((node) => node.id === id)
			);
		}
		expect((links.children!.find((node) => node.id === 'shop')!.content as Data).title).toBe(
			'Prints'
		);
		expect(lookOf(links.children!.find((node) => node.id === 'shop')!)).toBe('button');
		const icons = links.children!.find((node) => node.id === 'socials')!.children!;
		expect(icons.map((node) => node.id)).toEqual([
			'youtube',
			'bluesky',
			'instagram',
			'mail',
			'germ'
		]);
		expect(validateRecord(saved)).toEqual([]);
	});

	it('sections: an edit per section kind changes that node only; unknown sections stay', async () => {
		const { repo, doc } = load('sections');
		markStored(doc);
		open(doc);
		const page = doc.pages[0];
		const nodes = () => sectionsOf(page.value);
		const original = structuredClone(nodes());
		const intro = nodes().find((node) => node.id === 'intro')!;
		writeText(intro, '## We make places easy to read');
		const posts = nodes().find((node) => node.id === 'posts')!;
		setView(posts, 'compact');
		await saveSite(doc, repo);
		const saved = repo.get(PAGE, page.rkey)!.sections as AnyNode[];
		for (const node of saved) {
			const before = original.find((entry) => entry.id === node.id)!;
			if (node.id === 'intro') {
				expect(node).toEqual({
					...before,
					content: { ...(before.content as Data), text: '## We make places easy to read' }
				});
			} else if (node.id === 'posts') {
				expect(node.generatedChildren).toEqual({
					...(before.generatedChildren as Data),
					binding: { ...((before.generatedChildren as Data).binding as Data), view: 'compact' }
				});
			} else {
				expect(node).toEqual(before);
			}
		}
		expect(validateRecord(repo.get(PAGE, page.rkey))).toEqual([]);
	});

	it('switching the kind of a page writes preset only', async () => {
		const { repo, doc } = load('sections');
		markStored(doc);
		open(doc);
		const page = doc.pages[0];
		const before = structuredClone(page.value);
		expect(pageKind(page.value)).toBe('sections');
		setPageKind(page.value, 'links');
		await saveSite(doc, repo);
		// The save stamps `updatedAt`; otherwise only the preset changed.
		const { updatedAt, ...saved } = repo.get(PAGE, page.rkey)!;
		expect(typeof updatedAt).toBe('string');
		expect(saved).toEqual({ ...before, preset: 'links' });
		// Opening it again as a Links page adds nothing.
		const now = JSON.stringify(page.value);
		prepare(page.value);
		expect(JSON.stringify(page.value)).toBe(now);
	});

	it('multipage: a page whose grid is not a Bento grid is opened as stored, not given one', () => {
		const { doc } = load('multipage');
		for (const page of doc.pages) {
			const before = JSON.stringify(page.value);
			prepare(page.value);
			expect(JSON.stringify(page.value)).toBe(before);
			const cards = new PageCards(doc, page, ctx(doc.did)).open();
			expect(cards.every((card) => card instanceof NodeCard && card.node)).toBe(true);
		}
	});
});
