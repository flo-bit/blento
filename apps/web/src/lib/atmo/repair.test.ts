import { describe, expect, it } from 'vitest';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import { repairGrid } from './repair.ts';

const node = (id: string, x: number, y: number, h: number, mobileY: number, mobileH: number) =>
	({
		id,
		placement: {
			$type: 'page.atmo.placement#gridCell',
			wide: { x, y, width: 4, height: h },
			default: { x: 0, y: mobileY, width: 8, height: mobileH }
		}
	}) as unknown as AnyNode;

const at = (nodes: AnyNode[], id: string) => {
	const placement = nodes.find((n) => n.id === id)!.placement as Record<string, { y: number }>;
	return [placement.wide.y, placement.default.y];
};

describe('repairGrid', () => {
	it('puts the older of two cards on the same cell first, whatever the input order', () => {
		// rndm.blog: a map (3n2sqmezf22fl, older) and a grain gallery (3n2sqp5z3ykqh) on one cell.
		const build = () => [
			node('3n2sqp5z3ykqh', 4, 0, 4, 6, 6),
			node('3n2sqmezf22fl', 4, 0, 4, 6, 8),
			node('3n2m3s2burkkx', 0, 0, 4, 0, 6)
		];
		for (const nodes of [build(), build().reverse()]) {
			repairGrid(nodes);
			expect(at(nodes, '3n2sqmezf22fl')).toEqual([0, 6]);
			expect(at(nodes, '3n2sqp5z3ykqh')).toEqual([4, 14]);
		}
	});
});
