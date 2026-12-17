import { describe, expect, it } from 'vitest';
import { elements } from '#lib/page-editor/registry.ts';
import { catalog, defaultSize, entryOf, looksOf, search, sizesOf } from './catalog.ts';
import { variantLeaf } from './build.ts';
import { queryOf, readState } from '../dev/cards/state.ts';

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';

describe('card gallery', () => {
	it('lists every card the editor can add, each with an example', () => {
		expect(new Set(catalog.map((entry) => entry.id))).toEqual(
			new Set(elements.map((element) => element.type.type))
		);
		const empty = catalog.filter((entry) => !entry.examples.length).map((entry) => entry.id);
		expect(empty).toEqual([]);
	});

	it('builds every size and Look of every example as the published page reads it', () => {
		const broken: string[] = [];
		for (const entry of catalog)
			for (const example of entry.examples)
				for (const size of [...sizesOf(entry), ...sizesOf(entry, true)])
					for (const look of looksOf(entry, example)) {
						const leaf = variantLeaf(entry, example, { size, look: look.id, phone: false }, DID);
						if (!leaf) broken.push(`${entry.id} ${example.id}`);
						else if (
							look.id !== 'auto' &&
							leaf.item.cardData.look !== look.id &&
							entry.id !== 'social-icons'
						)
							broken.push(`${entry.id} ${look.id}`);
						else if (
							leaf.item.w !== size.w ||
							leaf.item.h !== size.h ||
							leaf.item.mobileW !== size.mw ||
							leaf.item.mobileH !== size.mh
						)
							broken.push(`${entry.id} ${size.label}`);
					}
		expect(broken).toEqual([]);
	});

	it('uses the editor sizes: its own default, and the phone presets on a phone', () => {
		// A new Bluesky feed is 4×6 wide and 8×10 on a phone (`size.default`), not 8×12.
		expect(defaultSize(entryOf('blueskyFeed')!)).toMatchObject({ w: 4, h: 6, mw: 8, mh: 10 });
		// Phone presets are the phone's own (`presetsFor(…, true)`): Tall does not fit a phone row.
		expect(sizesOf(entryOf('link')!).map((s) => s.label)).toEqual([
			'Small',
			'Wide',
			'Tall',
			'Large'
		]);
		expect(sizesOf(entryOf('clock')!, true).map((s) => [s.label, s.mw, s.mh])).toEqual([
			['Wide', 8, 4],
			['Large', 8, 8]
		]);
		// Without a choice in the editor, the card keeps its own default size.
		expect(sizesOf(entryOf('spotify-list-embed')!, true)).toEqual([
			expect.objectContaining({ label: 'Default', w: 4, h: 5, mw: 8, mh: 10 })
		]);
	});

	it('finds cards by name and other names', () => {
		expect(search('time').map((entry) => entry.id)).toContain('clock');
	});

	it('keeps its state in the URL', () => {
		const state = readState(new URLSearchParams('card=clock&scheme=dark&preset=mono-1&bogus=1'));
		expect(queryOf(state)).toBe('?card=clock&scheme=dark&preset=mono-1');
		expect(readState(new URLSearchParams('card=nope&view=tv'))).toMatchObject({
			card: '',
			view: 'desktop'
		});
	});
});
