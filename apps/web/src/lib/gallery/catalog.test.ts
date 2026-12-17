import { describe, expect, it } from 'vitest';
import { elements } from '#lib/page-editor/registry.ts';
import { catalog, looksOf, search, sizesOf } from './catalog.ts';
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
				for (const size of sizesOf(entry))
					for (const look of looksOf(entry, example)) {
						const leaf = variantLeaf(entry, example, { size, look: look.id, phone: false }, DID);
						if (!leaf) broken.push(`${entry.id} ${example.id}`);
						else if (
							look.id !== 'auto' &&
							leaf.item.cardData.look !== look.id &&
							entry.id !== 'social-icons'
						)
							broken.push(`${entry.id} ${look.id}`);
						else if (leaf.item.w !== size.w || leaf.item.h !== size.h)
							broken.push(`${entry.id} ${size.label}`);
					}
		expect(broken).toEqual([]);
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
