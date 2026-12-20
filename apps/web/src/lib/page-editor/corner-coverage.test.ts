/**
 * Every card someone can add, and every card view the published page has, is drawn by the corner
 * matrix (`e2e/corners.spec.ts`). A new type without a fixture in `e2e/fixtures/corners/cards.ts`
 * fails here, in `pnpm test`, instead of shipping without a theme and corner check.
 */
import { describe, expect, it } from 'vitest';
import { BODIES, FIXTURES } from '../../../e2e/fixtures/corners/cards.ts';
import { VIEWS } from '../page/cards/views.ts';
import { elements } from './registry.ts';

const covered = new Set<string>([
	...FIXTURES.map((card) => card.type),
	...BODIES.map((body) => body.kind)
]);
const required = [
	...new Set([...elements.map((entry) => entry.type.cardType), ...Object.keys(VIEWS)])
].sort();

describe('corner matrix coverage', () => {
	it('has a fixture for every addable card and every card view', () => {
		const missing = required.filter((type) => !covered.has(type));
		expect(missing, 'add a fixture to e2e/fixtures/corners/cards.ts').toEqual([]);
	});
});
