import type { Item } from '../types';
import { COLUMNS } from '#lib';

export function sortItems(a: Item, b: Item) {
	return a.y * COLUMNS + a.x - b.y * COLUMNS - b.x;
}
