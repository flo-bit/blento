import { expect, it } from 'vitest';
import { preview } from './preview.ts';

it('reserves one cell for the exact number of remaining namespaces only on overflow', () => {
	expect(preview('auto', 151, 124, 8)).toMatchObject({ visible: 3, more: 5, list: false });
	expect(preview('grid', 151, 124, 4)).toMatchObject({ visible: 4, more: 0 });
	expect(preview('grid', 130, 104, 8)).toMatchObject({ visible: 3, more: 5 });
	expect(preview('grid', 335, 124, 8)).toMatchObject({ visible: 8, more: 0 });
	expect(preview('grid', 335.9, 113.9, 8)).toMatchObject({ visible: 3, more: 5 });
	expect(preview('auto', 151, 308, 8)).toMatchObject({ visible: 6, more: 2, list: true });
	expect(preview('list', 130, 60, 8)).toMatchObject({ visible: 0, more: 8, list: true });
});

it('leaves SSR and the technical view complete', () => {
	expect(preview('grid', 0, 0, 50)).toMatchObject({ visible: 50, more: 0 });
	expect(preview('technical', 150, 130, 50)).toMatchObject({ visible: 50, more: 0 });
});
