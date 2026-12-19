/** Studio: one locked spread and one photograph that runs off the page. No open cells above
 * a card in either arrangement: the editor would move the cards up when one was replaced. */
import { block, siteOf, grid, photo, place, written, type Section } from './preview-content.ts';
import { prose } from './preview-notes.ts';

const spread = siteOf('mosaic');
const note = (id: string, text: string) =>
	written(
		id,
		'text',
		{ text },
		{ style: { surface: 'transparent', look: 'auto', verticalAlign: 'top' } }
	);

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
				[0, 0, 8, 2],
				[3, 0, 5, 2]
			),
			place(note('what', spread.description), [0, 2, 8, 2], [3, 2, 5, 1]),
			place(photo('portrait'), [0, 4, 7, 9], [0, 0, 3, 4]),
			place(note('lily', '**01**  Lily, Maria Lupan'), [0, 13, 8, 2], [0, 4, 3, 1]),
			place(
				photo('architecture', { ratio: 'original', x: 500, y: 450, zoom: 100 }),
				[1, 15, 7, 8],
				[3, 3, 5, 4]
			),
			place(note('stairs', '**02**  Stairs, Palina Kharlanovich'), [1, 23, 7, 3], [3, 7, 5, 1]),
			place(photo('detail'), [0, 26, 8, 5], [0, 5, 3, 2]),
			place(note('water', '**03**  Water, Regine Tholen'), [0, 31, 8, 2], [0, 7, 3, 1])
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
