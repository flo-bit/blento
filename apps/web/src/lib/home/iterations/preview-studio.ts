/** Studio: one locked spread and one photograph that runs off the page. No open cells above
 * a card in either arrangement: the editor would move the cards up when one was replaced. */
import { block, siteOf, grid, photo, place, written, type Section } from './preview-content.ts';
import { prose } from './preview-notes.ts';

const spread = siteOf('mosaic');
const note = (id: string, text: string) =>
	written(id, 'text', { text }, { style: { surface: 'transparent', look: 'auto' } });

export const studio = (): Section[] => [
	grid(
		'opening',
		[
			place(
				written(
					'name-atmo',
					'text',
					{ text: spread.name },
					{ style: { surface: 'transparent', look: 'display', verticalAlign: 'bottom' } }
				),
				[0, 0, 8, 3],
				[3, 0, 5, 2]
			),
			place(note('what', spread.description), [0, 3, 8, 2], [3, 2, 5, 1]),
			place(photo('portrait'), [0, 5, 6, 9], [0, 0, 3, 4]),
			place(note('lily', '**01**  Lily, Maria Lupan'), [0, 14, 8, 2], [0, 4, 3, 1]),
			place(
				photo('architecture', { ratio: 'original', x: 500, y: 450, zoom: 100 }),
				[0, 16, 8, 13],
				[3, 3, 5, 5]
			),
			place(note('stairs', '**02**  Stairs, Palina Kharlanovich'), [0, 29, 8, 2], [3, 8, 5, 1]),
			place(photo('detail'), [2, 31, 6, 7], [0, 5, 3, 3]),
			place(note('water', '**03**  Water, Regine Tholen'), [2, 38, 6, 2], [0, 8, 3, 1])
		],
		{ width: 'wide', bodyLeading: 'compact', space: 'compact' }
	),
	block(
		'beach',
		'card',
		[photo('fuji')],
		{ frame: 'bleed', height: 'tall' },
		{ width: 'full', space: 'flush' }
	),
	prose(
		'print-credit',
		'**04**  Mount Fuji, [Jayesh Patel](https://unsplash.com/photos/zHRlfpTGXx8)'
	)
];
