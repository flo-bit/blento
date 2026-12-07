import { compactItems, fixAllCollisions } from '#lib/layout/algorithms.ts';
import type { Item } from '#lib/types.ts';
import type { AnyNode } from './item.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

/** The legacy renderer repairs overlaps on every read; a converted page gets the same repair. */
export function repairGrid(children: AnyNode[]): void {
	// Cards on the same cell keep the legacy order: the index lists records newest first, and the
	// compaction keeps that order for ties. Record keys are TIDs, so newest first is descending.
	const ordered = children.toSorted((a, b) => (a.id > b.id ? -1 : a.id < b.id ? 1 : 0));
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
