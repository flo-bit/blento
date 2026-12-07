import { describe, expect, it } from 'vitest';
import type { AnyNode } from './item.ts';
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
	it('puts the newer of two cards on the same cell first, as the legacy renderer did', () => {
		// rndm.blog: a map and a gallery both at x4 y0 (wide) and y6 (narrow); the map is newer.
		const nodes = [
			node('3n2sqp5z3ykqh', 4, 0, 4, 6, 6),
			node('3n2sqmezf22fl', 4, 0, 4, 6, 8),
			node('3n2m3s2burkkx', 0, 0, 4, 0, 6)
		];
		repairGrid(nodes);
		expect(at(nodes, '3n2sqp5z3ykqh')).toEqual([0, 6]);
		expect(at(nodes, '3n2sqmezf22fl')).toEqual([4, 12]);
		// Whatever order the nodes come in.
		const reversed = [
			node('3n2sqmezf22fl', 4, 0, 4, 6, 8),
			node('3n2sqp5z3ykqh', 4, 0, 4, 6, 6),
			node('3n2m3s2burkkx', 0, 0, 4, 0, 6)
		];
		repairGrid(reversed);
		expect(at(reversed, '3n2sqp5z3ykqh')).toEqual([0, 6]);
	});
});
