import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { countNodes, type Node } from '@atmo-dev/kit/page';
import { describe, expect, it } from 'vitest';
import { migrate } from './migrate.ts';

const require = createRequire(import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

describe('fixtures', () => {
	it('the kit’s bento fixture is exactly the migration of its legacy records', () => {
		const legacy = read(new URL('../fixtures/bento/legacy.json', import.meta.url).pathname);
		const result = migrate(legacy)!;
		const bundle = read(require.resolve('@atmo-dev/kit/page/fixtures/bento/bundle.json'));
		// The fixture adds two nodes from another app at the end of the grid; nothing else differs.
		const grid = bundle.records[1].value.sections.find((s: Node) => s.preset === 'grid');
		expect(grid.children.splice(-2).map((node: Node) => node.id)).toEqual([
			'other-app-1',
			'other-app-2'
		]);
		expect(bundle.records.slice(0, 2)).toEqual(
			JSON.parse(
				JSON.stringify([result.site, { uri: result.pages[0].uri, value: result.pages[0].value }])
			)
		);
		expect(countNodes(result.pages[0].value)).toBeGreaterThan(10);
	});
});
