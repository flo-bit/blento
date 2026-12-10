import { compactItems, fixAllCollisions } from '#lib/layout/algorithms.ts';
import type { Item } from '#lib/types.ts';
import type { AnyNode } from '#lib/page/bridge/item.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

/** The legacy renderer repairs overlaps on every read; a converted page gets the same repair. */
export function repairGrid(children: AnyNode[]): void {
	// Cards on the same cell: the older record key first, as on main. blento.app's order comes
	// from its index's write times, which another index cannot reproduce; ascending keys match
	// it on most published sites with ties (rndm.blog and cosmicfalcon differ).
	const ordered = children.toSorted((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	const items = ordered.map((child) => {
		const placement = obj(child.placement);
		const wide = obj(placement.wide);
		const narrow = obj(placement.default);
		return {
			id: child.id,
			x: wide.x,
			y: wide.y,
			w: wide.width,
			h: wide.height,
			mobileX: narrow.x,
			mobileY: narrow.y,
			mobileW: narrow.width,
			mobileH: narrow.height
		} as Item;
	});
	for (const mobile of [false, true]) {
		fixAllCollisions(items, mobile);
		compactItems(items, mobile);
	}
	ordered.forEach((child, index) => {
		const placement = obj(child.placement);
		const item = items[index];
		Object.assign(obj(placement.wide), { x: item.x, y: item.y });
		Object.assign(obj(placement.default), { x: item.mobileX, y: item.mobileY });
	});
}
