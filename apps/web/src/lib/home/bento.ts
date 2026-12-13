// The demo is a fixed 4 × 3 board. Store each card's top left cell in reading order.
export const titles = {
	tram: 'tram photo',
	map: 'map',
	dog: 'dog photo',
	live: 'live card',
	music: 'record',
	link: 'video link'
};
export type Tile = keyof typeof titles;
export type Layout = Record<Tile, number>;
export const tiles = Object.keys(titles) as Tile[];
export const initial: Layout = { tram: 0, map: 2, dog: 3, live: 6, music: 8, link: 10 };
export const width = (tile: Tile) => (tile === 'map' || tile === 'dog' ? 1 : 2);
export const height = (tile: Tile) => (tile === 'tram' ? 2 : 1);

// Fill the first free cell, trying each remaining card. This small, finite set lets
// us pick a snug layout without moving unrelated cards every time someone drags.
function arrangements() {
	const result: Layout[] = [];
	const board = { ...initial };
	function fill(remaining: Tile[], occupied: number) {
		if (!remaining.length) {
			result.push({ ...board });
			return;
		}
		let cell = 0;
		while (occupied & (1 << cell)) cell++;
		for (const tile of remaining) {
			if ((cell % 4) + width(tile) > 4 || Math.floor(cell / 4) + height(tile) > 3) continue;
			const row = ((1 << width(tile)) - 1) << cell;
			const mask = height(tile) === 2 ? row | (row << 4) : row;
			if (occupied & mask) continue;
			board[tile] = cell;
			fill(
				remaining.filter((other) => other !== tile),
				occupied | mask
			);
		}
	}
	fill(tiles, 0);
	return result;
}

let layouts: Layout[] | undefined;
export function place(from: Layout, tile: Tile, x: number, y: number): Layout {
	let best = from;
	let score = Infinity;
	for (const layout of (layouts ??= arrangements())) {
		const target = layout[tile];
		const distance = Math.abs((target % 4) - x) + Math.abs(Math.floor(target / 4) - y);
		let cost = distance * 100;
		if (cost > score) continue;
		for (const name of tiles) {
			if (name === tile || layout[name] === from[name]) continue;
			const dx = Math.abs((layout[name] % 4) - (from[name] % 4));
			const dy = Math.abs(Math.floor(layout[name] / 4) - Math.floor(from[name] / 4));
			cost += 5 + dx + dy;
		}
		if (cost < score) {
			score = cost;
			best = layout;
		}
	}
	return best[tile] === from[tile] ? from : best;
}

export function shuffle(from: Layout) {
	const choices = (layouts ??= arrangements()).filter((layout) => layout.tram !== from.tram);
	return choices[Math.floor(Math.random() * choices.length)];
}
