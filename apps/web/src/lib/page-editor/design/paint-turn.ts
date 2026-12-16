import type { ColorRole } from './catalog.ts';

/** A paint sample on the homepage's wheel on its way to a single color, or back to its palette. */
export type Turn = { to: 'color' | 'palette'; role: ColorRole };

/** The top edges of a palette's second and third color. */
export const cuts = {
	peak: '0 9px, 30% 0, 72% 11px, 100% 3px',
	slope: '0 0, 100% 12px',
	stairs: '0 10px, 32% 10px, 32% 5px, 67% 5px, 67% 0, 100% 0',
	swell: '0 10px, 10% 12px, 20% 12px, 30% 10px, 60% 2px, 70% 0, 80% 0, 90% 2px, 100% 6px',
	notch: '0 0, 40% 0, 50% 11px, 60% 0, 100% 0',
	arc: '0 12px, 10% 8px, 25% 3px, 40% 1px, 50% 0, 60% 1px, 75% 3px, 90% 8px, 100% 12px'
};
export type Cut = keyof typeof cuts;

/** Across in percent of the part's width and in pixels, then down in pixels. */
type Point = [percent: number, x: number, y: number];
type Part = { top: number; x: number; y: number };

const edge = (cut: Cut, x: number, y: number): Point[] =>
	cuts[cut].split(', ').map((point) => {
		const [across, down] = point.split(' ').map(parseFloat);
		return [across, x, down + y];
	});

/**
 * What shows of one of a card's three parts, and the same outline grown over the whole card. Both
 * are in the part's own box and have the same points, so one can move into the other with its cut
 * edges intact. `x` and `y` are how far each part has been moved from its place.
 */
export function flood(at: number, parts: Part[], edges: [Cut, Cut], height: number) {
	const me = parts[at];
	const line = (index: number) => {
		const { top, x, y } = parts[index];
		return edge(edges[index - 1], x - me.x, top + y - me.top - me.y);
	};
	const flat = (y: number): Point[] => [
		[0, 0, y - me.top],
		[100, 0, y - me.top]
	];
	// Cuts are 12px deep at most.
	const above = -24;
	const below = height + 12;
	const over = at ? line(at) : flat(above);
	const under = at < 2 ? line(at + 1) : flat(below);
	return {
		part: [...over, ...under.reverse()],
		whole: [
			...(at ? edge(edges[at - 1], 0, above - me.top) : flat(above)),
			...(at < 2 ? edge(edges[at], 0, below - me.top) : flat(below)).reverse()
		]
	};
}

export const polygon = (points: Point[]) =>
	`polygon(${points.map(([percent, x, y]) => `calc(${percent}% + ${x}px) ${y}px`).join()})`;
