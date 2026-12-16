/** One ordinary editor grid. The board opens on the middle four wide columns, even on phones. */
import type { PageNode } from '@atmo-dev/kit/page';
import { withBoard } from '#lib/page/board.ts';
import { clock, copy, GITHUB, grid, photo, place, SITE, written } from './preview-content.ts';

const social = (platform: string, href: string) =>
	written(platform, 'bigsocial', { platform, href }, { style: { look: 'brand' } });

const resource = (id: string, title: string, href: string) => written(id, 'link', { title, href });

export function canvasSections(origin: string = SITE): (PageNode & { id: string })[] {
	const name = written(
		'name',
		'text',
		{ text: copy.name, textSize: 1 },
		{ style: { verticalAlign: 'center', look: 'display', surface: 'accent' } }
	);
	const about = written(
		'about',
		'text',
		{ text: copy.what, textSize: 1 },
		{ style: { verticalAlign: 'center', surface: 'base' } }
	);
	const enter = written(
		'enter',
		'button',
		{ href: `${origin}/edit/try`, text: copy.try },
		{ style: { look: 'classic', surface: 'accent' } }
	);
	const children = [
		place(name, [0, 0, 8, 4], [2, 2, 4, 2]),
		place(about, [0, 4, 8, 4], [2, 4, 4, 2]),
		place(enter, [0, 8, 8, 2], [2, 6, 4, 1]),
		place(photo('city'), [0, 10, 4, 4], [2, 0, 2, 2]),
		place(clock('Asia/Tokyo', 'Osaka'), [4, 10, 4, 4], [4, 0, 2, 2]),
		place(social('github', GITHUB), [0, 14, 4, 4], [0, 3, 2, 2]),
		place(social('bluesky', 'https://bsky.app/'), [4, 14, 4, 4], [6, 1, 2, 2]),
		place(photo('fuji'), [0, 18, 4, 6], [0, 0, 2, 3]),
		place(photo('detail'), [4, 18, 4, 6], [0, 5, 2, 3]),
		place(photo('harbor'), [0, 24, 4, 6], [6, 3, 2, 3]),
		place(photo('architecture'), [4, 24, 4, 4], [6, 6, 2, 2]),
		// Beyond the opening, links sit nearby once. Only uncaptioned photos tile the plane.
		place(
			resource('apps', 'App directory', 'https://apps.atmo.tools/'),
			[4, 28, 4, 4],
			[0, 8, 2, 2]
		),
		place(resource('protocol', 'AT Protocol', 'https://atproto.com/'), [0, 30, 4, 4], [2, 8, 2, 2]),
		place(resource('music', 'Track music', 'https://teal.fm/'), [4, 32, 4, 4], [4, 8, 2, 2]),
		place(photo('portrait'), [0, 36, 4, 4], [0, 10, 4, 3]),
		place(photo('headland'), [4, 36, 4, 4], [4, 10, 4, 3]),
		place(photo('shallows'), [0, 40, 4, 4], [0, 13, 4, 3]),
		place(photo('coast'), [0, 44, 8, 4], [4, 13, 4, 2]),
		place(photo('dunes'), [4, 40, 4, 4], [4, 15, 3, 3]),
		place(photo('quay'), [0, 48, 8, 4], [0, 16, 4, 2]),
		place(photo('sunset'), [0, 52, 8, 6], [0, 18, 4, 3])
	];
	const section = grid('board', children, { width: 'full', space: 'flush' });
	return [{ ...withBoard(section, true), id: section.id }];
}
