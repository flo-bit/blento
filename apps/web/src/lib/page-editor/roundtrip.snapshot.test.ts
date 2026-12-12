/**
 * The v3 editor over every site of the card-usage snapshot (spec E4f, for E5): each site is opened
 * as v3 opens it (`legacyDocument` through `migrate()`, then `openEditor`, which converts stored
 * section labels), and published without edits to a `FakeRepo` through the kit's save pipeline.
 *
 * - The records written are byte-identical to what the save pipeline writes for `migrate()`'s
 *   document directly (tasks run the same on both sides): opening a site in v3 and publishing it
 *   adds nothing of its own.
 * - The legacy records are never written.
 *
 * Then the stored sites (the records just written) are opened again and saved: nothing is written
 * but the pages whose sections have labels, which v3 turns into Heading elements (spec E5 step 5).
 *
 * A third copy is edited before first publication. Removing just the added section from that
 * output must recover the same original site and pages, including all resolved blob references.
 *
 * Only with `pnpm test:replay`; `BLENTO_SNAPSHOT` points at it.
 */
import { describe, expect, it } from 'vitest';
import { migrate } from '@blento/legacy-migrate';
import {
	FakeRepo,
	isMigrated,
	saveDocument,
	type PageDocument
} from '@atmo-dev/kit/page-editor/core';
import { listRepos, readRepo } from '../../../../../packages/legacy-migrate/scripts/snapshot.ts';
import { kindOf, openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';

const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);
const sites = import.meta.env.MODE === 'replay' ? listRepos() : [];

function asDocument(did: string, result: NonNullable<ReturnType<typeof migrate>>): PageDocument {
	return {
		did,
		origin: 'legacy',
		site: { cid: null, value: structuredClone(result.site.value) as never },
		pages: result.pages.map((page) => ({
			rkey: rkeyOf(page.uri),
			key: page.legacyPage,
			cid: null,
			value: structuredClone(page.value) as never
		})),
		tasks: structuredClone(result.todo) as never,
		deleted: []
	};
}

/** A repository that has every blob the site's records name (the owner's PDS has them). */
function repoFor(did: string, records: unknown) {
	const repo = new FakeRepo(did);
	JSON.stringify(records, (_key, value) => {
		if (value?.$type === 'blob' && typeof value.ref?.$link === 'string')
			repo.blobs.set(value.ref.$link, { bytes: new Uint8Array([1]), mimeType: value.mimeType });
		return value;
	});
	return repo;
}

describe.skipIf(!sites.length)('v3 over the card-usage snapshot', () => {
	it('preserves migrated records on first publish, with and without a new styled section', async () => {
		let compared = 0;
		let converted = 0;
		const failures: string[] = [];
		const refused: Record<string, number> = {};
		for (const did of sites) {
			const result = migrate(readRepo(did));
			if (!result || result.unmapped.length) continue;
			// Two repositories, two saves of the same site: v3 (opened, labels converted) and the
			// pipeline straight on migrate()'s document.
			const direct = repoFor(did, result);
			const viaEditor = repoFor(did, result);
			const legacy = { legacy: { migrate: async () => asDocument(did, result) } };
			const resolveHandle = async () => 'did:plc:resolvedhandle';
			// The baseline: the save pipeline straight on migrate()'s document.
			const { result: a } = await saveDocument(direct.host(legacy), asDocument(did, result), {
				resolveHandle
			});
			// v3: opened as the editor opens it, then published without edits.
			const editor = openEditor(viaEditor.host(legacy), asDocument(did, result), {
				save: { resolveHandle }
			});
			await editor.refreshWritable();
			const b = await editor.save();
			if (a.error || b.error) {
				// The same refusal on both sides (an unsafe SVG, a blob it cannot copy) is fine.
				if (JSON.stringify(a.error) !== JSON.stringify(b.error))
					failures.push(`${did}: ${JSON.stringify(a.error)} vs ${JSON.stringify(b.error)}`);
				const why = a.error?.message ?? '';
				refused[why] = (refused[why] ?? 0) + 1;
				continue;
			}
			const records = (repo: FakeRepo, added?: { page: string; id: string }) =>
				JSON.stringify(
					[...repo.records.entries()]
						.filter(([key]) => key.startsWith('page.atmo.'))
						.map(([key, entry]) => {
							const value = { ...entry.value, updatedAt: undefined };
							if (added && key === added.page && Array.isArray(entry.value.sections))
								return [
									key,
									{
										...value,
										sections: entry.value.sections.filter((n: { id: string }) => n.id !== added.id)
									}
								];
							return [key, value];
						})
						.sort()
				);
			if (records(direct) !== records(viaEditor)) failures.push(`${did}: records differ`);
			if ([...viaEditor.records.keys()].some((key) => key.startsWith('app.blento.')))
				failures.push(`${did}: wrote a legacy record`);
			// A separate first publish, not a second save of the no-edit control above.
			const edited = repoFor(did, result);
			const doc = asDocument(did, result);
			const ed = new EditorState(
				openEditor(edited.host(legacy), doc, { save: { resolveHandle } }),
				async () => doc
			);
			const id = ed.addSection('links', 'divider');
			const added = ed.find(id)?.node;
			if (!added) {
				failures.push(`${did}: could not insert section`);
				continue;
			}
			ed.setBlock(added, { pattern: 'stars' });
			ed.setSectionLook(added, { surface: 'wash', space: 'compact' });
			ed.undo();
			ed.redo();
			await ed.core.refreshWritable();
			const saved = await ed.core.save();
			const page = `page.atmo.page/${ed.open}`;
			const nodes = edited.records.get(page)?.value.sections;
			const section = Array.isArray(nodes) && nodes.find((node) => node.id === id);
			if (
				saved.error ||
				section?.preset !== 'divider' ||
				section.style?.block?.pattern !== 'stars' ||
				section.style?.section?.surface !== 'wash'
			)
				failures.push(`${did}: creative section did not survive publish`);
			if (records(edited, { page, id }) !== records(direct))
				failures.push(`${did}: edit changed original records`);
			if ([...edited.records.keys()].some((key) => key.startsWith('app.blento.')))
				failures.push(`${did}: edit wrote a legacy record`);
			// Stored now: opened again and saved, nothing is written.
			const stored: PageDocument = {
				did,
				origin: 'stored',
				site: {
					cid: viaEditor.records.get('page.atmo.site/self')!.cid,
					value: structuredClone(viaEditor.get('page.atmo.site', 'self')) as never
				},
				pages: [...viaEditor.records.entries()]
					.filter(([key]) => key.startsWith('page.atmo.page/'))
					.map(([key, entry]) => ({
						rkey: key.split('/')[1],
						cid: entry.cid,
						value: structuredClone(entry.value) as never
					})),
				tasks: [],
				deleted: []
			};
			const again = openEditor(viaEditor.host(), stored);
			await again.refreshWritable();
			expect(isMigrated(stored)).toBe(true);
			const second = await again.save();
			// Only pages with labelled grids or links columns are written: those labels become
			// Heading elements. Lists and text sections keep theirs.
			const labelled = new Set(
				stored.pages
					.filter((page) =>
						(page.value.sections ?? []).some(
							(node) =>
								typeof node.label === 'string' &&
								node.label.trim() &&
								(kindOf(node) === 'grid' || kindOf(node) === 'links')
						)
					)
					.map((page) => page.rkey)
			);
			if (labelled.size) converted++;
			for (const uri of second.written) {
				if (!labelled.has(rkeyOf(uri))) failures.push(`${did}: second save wrote ${uri}`);
			}
			if (second.error) failures.push(`${did}: second save ${second.error.message}`);
			compared++;
		}
		console.log(
			`v3 round trip: ${compared} of ${sites.length} sites compared; ${converted} stored sites had section labels, converted to Headings`,
			refused
		);
		expect(failures.slice(0, 20)).toEqual([]);
		expect(compared).toBeGreaterThan(sites.length * 0.9);
	}, 600_000);
});
