import { expect, it } from 'vitest';
import type { PageNode } from '@atmo-dev/kit/page';
import { readNode } from './bridge/item.ts';
import { looksOf, withLook } from './look.ts';

const ctx = {
	did: 'did:plc:leoreviewfixtureaaaaaaaa',
	todo: [],
	platformHex: () => undefined,
	detectPlatform: () => null
};
const vcard = 'BEGIN:VCARD\r\nFN:Zoë\r\nTEL:+12025550148\r\nX-EXAMPLE:preserved\r\nEND:VCARD';

for (const type of ['atprotocollections', 'vcard']) {
	it(`${type} looks round-trip through the page reader without editing the original content`, () => {
		const node = {
			id: 'n',
			kind: 'leaf',
			content:
				type === 'vcard'
					? {
							$type: 'page.atmo.content#link',
							uri: `data:text/vcard;charset=utf-8,${encodeURIComponent(vcard)}`
						}
					: { $type: 'page.atmo.card#collections' }
		} as PageNode;
		for (const choice of looksOf(type).slice(1)) {
			const changed = withLook(node, type, choice.id);
			const item = readNode(changed, ctx)?.leaf.item;
			expect(item?.cardType).toBe(type);
			expect(item?.cardData.look).toBe(choice.id);
			if (type === 'vcard') expect(item?.cardData.vcard).toBe(vcard);
			expect(withLook(changed, type)).toEqual(node);
		}
	});
}
