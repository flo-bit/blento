/** One editable section per Simple layout, as the editor stores it. */
import type { SimpleLayout } from '#lib/page-editor/recipes.ts';
import {
	block,
	button,
	cards,
	clock,
	copy,
	github,
	grid,
	map,
	photo,
	place,
	SITE,
	words,
	written,
	type Fields,
	type Section
} from './preview-content.ts';

const layouts: Record<SimpleLayout, (origin: string) => Section> = {
	// Classic Blento: one day in one place. The map, its local time, the ride and the picture belong
	// together; the main link comes first on a phone and sits under the map on a wide page.
	grid: () =>
		grid('section', [
			place(
				written(
					'ride',
					'button',
					{
						text: 'Ride to Osaka Castle',
						href: 'https://www.openstreetmap.org/directions?engine=fossgis_osrm_bike&route=34.6525%2C135.5063%3B34.6867%2C135.5262'
					},
					{ style: { surface: 'accent', look: 'filled' } }
				),
				[0, 0, 8, 2],
				[0, 4, 4, 1]
			),
			place(map('Osaka', '34.6525', '135.5063', 12), [0, 2, 8, 6], [0, 0, 4, 4]),
			place(clock('Asia/Tokyo', 'Local time'), [0, 8, 5, 4], [4, 0, 2, 2]),
			place(cards.drawing, [5, 8, 3, 4], [6, 0, 2, 2]),
			place(
				{ ...photo('city', { ratio: 'original', x: 520, y: 500, zoom: 100 }), label: 'Shinsekai' },
				[0, 12, 8, 8],
				[4, 2, 4, 5]
			),
			place(
				written(
					'note',
					'text',
					{ text: 'Next trip: Mount Fuji' },
					{ style: { surface: 'base', look: 'display', verticalAlign: 'center' } }
				),
				[0, 20, 4, 4],
				[0, 5, 2, 2]
			),
			place(photo('fuji'), [4, 20, 4, 4], [2, 5, 2, 2])
		]),

	// Four rows, nothing else.
	links: () =>
		block(
			'section',
			'links',
			[
				written('protocol', 'link', { href: 'https://atproto.com', title: 'AT Protocol' }),
				written('bluesky', 'link', { href: 'https://bsky.app', title: 'Bluesky' }),
				written('apps', 'link', {
					href: 'https://apps.atmo.tools',
					title: 'Atmosphere apps'
				}),
				github('github', 'link')
			],
			undefined,
			{ width: 'narrow' }
		),

	// Photos only, edge to edge. Quiet, gray-blue pictures, a wide one beside a tall one in each row.
	gallery: () =>
		block(
			'section',
			'gallery',
			(['coast', 'architecture', 'portrait', 'detail'] as const).map((key) => photo(key)),
			{ layout: 'Justified', columns: 2, gap: 'Small', rounded: false },
			{ width: 'full', space: 'compact' }
		),

	// One row of square slides: photos and working cards in turn.
	carousel: () =>
		block(
			'section',
			'carousel',
			[
				photo('portrait', { ratio: 'original', x: 500, y: 200, zoom: 100 }),
				cards.statement,
				photo('detail'),
				clock('Atlantic/Reykjavik', 'Reykjavík'),
				photo('architecture', { ratio: 'original', x: 500, y: 420, zoom: 100 }),
				cards.live,
				photo('fruit')
			],
			{ size: 'Large' },
			{ width: 'full', space: 'compact' }
		),

	hero: (origin) =>
		block(
			'section',
			'hero',
			[
				words('hero-title', copy.name),
				words('hero-text', `${copy.what}\nTry it without signing in. ${copy.account}`),
				photo('detail'),
				button('hero-try', origin),
				github('hero-github', 'button')
			],
			{ position: 3, overlay: 10, height: 'viewport' },
			{ width: 'full', space: 'flush' }
		),

	// White paper, so the pear's own background disappears into it.
	collage: (origin) =>
		block(
			'section',
			'collage',
			[
				photo('fruit'),
				photo('city'),
				photo('architecture'),
				words('atmo', 'atmo'),
				words('page', '.page'),
				words('what', copy.what),
				words('start', 'Try the\neditor')
			],
			{
				ratio: 'landscape',
				paper: '#ffffff',
				sheets: ['cover'],
				pieces: [
					piece('pear', 'photo', 500, 500, 600, 0, { slot: 0 }),
					piece('city', 'photo', 190, 780, 310, -7, { slot: 1 }),
					piece('city-tape', 'tape', 180, 640, 120, -12, { color: '#f2c84b' }),
					piece('stairs', 'photo', 850, 290, 210, 6, { slot: 2 }),
					piece('stairs-tape', 'tape', 870, 75, 110, 11, { color: '#f2c84b' }),
					piece('atmo', 'type', 320, 220, 1750, 0, { slot: 3, color: '#171717' }),
					piece('page', 'type', 665, 800, 1750, 0, { slot: 4, color: '#171717' }),
					piece('what', 'type', 192, 470, 320, 0, { slot: 5, color: '#171717', face: 'Simple' }),
					piece('burst', 'burst', 870, 570, 200, 8, { color: '#f23d21' }),
					piece('start', 'type', 870, 570, 310, 8, {
						slot: 6,
						color: '#000000',
						href: `${origin}/edit/try`
					})
				]
			},
			{ width: 'wide', space: 'compact' }
		)
};

/** One thing on a collage or zine sheet. */
function piece(
	key: string,
	kind: string,
	x: number,
	y: number,
	width: number,
	angle: number,
	rest: Fields
) {
	const base = { slot: -1, color: '#27272a', face: 'Poster', href: '', locked: false };
	return { ...base, key, sheet: 'cover', kind, x, y, width, angle, ...rest };
}

/** The page's content in a Simple layout: always exactly one section. */
export function simpleSections(layout: SimpleLayout, origin = SITE): Section[] {
	return [layouts[layout](origin)];
}
