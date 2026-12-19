/** One editable section per Simple layout, as the editor stores it. */
import type { SimpleLayout } from '#lib/page-editor/recipes.ts';
import {
	block,
	button,
	cards,
	clock,
	copy,
	github,
	GITHUB,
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
	// A night ride and a destination. Lead with the photograph on both screens, but keep
	// directions first in the tab order, ahead of the interactive map.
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
				[0, 5, 8, 2],
				[4, 3, 4, 1]
			),
			place(
				{ ...photo('city', { ratio: 'original', x: 565, y: 630, zoom: 108 }), label: 'Shinsekai' },
				[0, 0, 8, 5],
				[0, 0, 4, 4]
			),
			place(map('Osaka', '34.6525', '135.5063', 12), [0, 7, 5, 6], [4, 0, 4, 3]),
			place(cards.drawing, [5, 7, 3, 3], [0, 4, 2, 2]),
			// The horizontal time would clip in the three-column phone slot on digital themes.
			place(
				written('clock', 'clock', { timezone: 'Asia/Tokyo' }, { style: { look: 'stacked' } }),
				[5, 10, 3, 3],
				[2, 4, 2, 2]
			),
			place(
				{
					...photo('fuji', { ratio: 'original', x: 500, y: 810, zoom: 100 }),
					label: 'Next ride: Mount Fuji'
				},
				[0, 13, 8, 4],
				[4, 4, 4, 2]
			)
		]),

	// Give each bookmark a reason to visit, even with no fetched metadata.
	links: () =>
		block(
			'section',
			'links',
			[
				written('apps', 'link', {
					href: 'https://apps.atmo.tools',
					title: 'App directory',
					description: 'Explore the Atmosphere'
				}),
				written('bluesky', 'link', {
					href: 'https://bsky.app',
					title: 'Bluesky',
					description: 'Find people to follow'
				}),
				written('protocol', 'link', {
					href: 'https://atproto.com',
					title: 'Developer docs',
					description: 'Build your first app'
				}),
				written('github', 'link', {
					href: GITHUB,
					title: 'Page source',
					description: 'Read the code on GitHub'
				})
			],
			undefined,
			{ width: 'narrow' }
		),

	// From a ripple to the horizon. Alternate wide shots and verticals in the opening pairs.
	gallery: () =>
		block(
			'section',
			'gallery',
			(['detail', 'portrait', 'architecture', 'shallows', 'headland', 'sunset'] as const).map(
				(key) => photo(key)
			),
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
