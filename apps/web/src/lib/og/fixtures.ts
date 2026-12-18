/**
 * Varied, realistic share card content for tests and local comparison sheets. Fictional people;
 * image `cid`s are paths of the homepage's own sample files (`static/home/...`).
 */
import { presetTheme, type PresetId } from '@atmo-dev/kit/page-theme';
import type { ShareContent } from './card.ts';
import { shareTheme, type ShareTheme } from './theme.ts';

const img = (path: string) => ({ cid: path });
function theme(
	preset: PresetId,
	accent: string,
	base: string,
	scheme: 'light' | 'dark' = 'light',
	extra: Record<string, unknown> = {}
): ShareTheme {
	return shareTheme({
		...presetTheme(preset, { accent: accent as never, base: base as never, scheme }),
		...extra
	});
}
const serif = { family: 'Source Serif 4', generic: 'serif' };
const mono = { family: 'Geist Mono', generic: 'mono' };

export const fixtures: { id: string; content: ShareContent; theme: ShareTheme }[] = [
	{
		id: 'bento',
		theme: theme('classic-1', 'sky', 'zinc'),
		content: {
			name: 'Noor Haddad',
			description: 'Designer and occasional baker in Lisbon. I make small tools for big walls.',
			address: '@noor.example.com',
			avatar: img('preview/portrait.webp'),
			photos: [img('lisbon.webp'), img('corgi.webp')],
			gridTiles: 6,
			tiles: [
				{ kind: 'photo', image: img('lisbon.webp') },
				{ kind: 'text', text: 'Currently: a typeface for tram stops.', heading: true },
				{ kind: 'social', platform: 'bluesky', color: '#1185FE' },
				{ kind: 'photo', image: img('corgi.webp') },
				{
					kind: 'link',
					title: 'Wall Atlas',
					host: 'wallatlas.example',
					image: img('preview/architecture.webp')
				},
				{ kind: 'social', platform: 'github', color: '#181717' }
			],
			links: [
				{ title: 'Wall Atlas', host: 'wallatlas.example' },
				{ title: 'Bluesky', host: 'bsky.app', platform: 'bluesky' },
				{ title: 'GitHub', host: 'github.com', platform: 'github' }
			]
		}
	},
	{
		id: 'photographer',
		theme: theme('minimal-1', 'amber', 'neutral', 'dark', {
			headingFont: serif,
			bodyFont: mono
		}),
		content: {
			name: 'Ida Rook',
			description: 'A winter survey of the North Sea, told in six exposures.',
			address: '@idarook.example',
			avatar: img('preview/avatar.webp'),
			photos: [
				img('preview/headland.webp'),
				img('preview/coast.webp'),
				img('preview/quay.webp'),
				img('preview/shallows.webp'),
				img('preview/sunset.webp')
			],
			tiles: [
				{ kind: 'photo', image: img('preview/headland.webp') },
				{ kind: 'photo', image: img('preview/coast.webp') },
				{ kind: 'photo', image: img('preview/quay.webp') },
				{ kind: 'photo', image: img('preview/shallows.webp') }
			],
			links: []
		}
	},
	{
		id: 'linkinbio',
		theme: theme('playful-1', 'violet', 'stone'),
		content: {
			name: 'Mira Okafor',
			description: 'Podcast host, plant person, recovering DJ.',
			address: '@mira.example.com',
			avatar: img('leo.webp'),
			photos: [],
			tiles: [],
			links: [
				{ title: 'New episode: Soil & Signal', host: 'podcast.example' },
				{ title: 'Instagram', host: 'instagram.com', platform: 'instagram' },
				{ title: 'YouTube', host: 'youtube.com', platform: 'youtube' },
				{ title: 'Spotify', host: 'spotify.com', platform: 'spotify' },
				{ title: 'Bluesky', host: 'bsky.app', platform: 'bluesky' }
			]
		}
	},
	{
		id: 'article',
		theme: theme('minimal-1', 'rose', 'stone', 'light'),
		content: {
			name: 'Field notes',
			title: 'Why I moved my whole site into my own repository',
			description: 'Owning the data turned out to be the easy part.',
			address: 'jonas.example.com',
			avatar: img('preview/portrait.webp'),
			photos: [],
			tiles: [],
			links: [],
			article: { date: '20 Nov 2026' }
		}
	},
	{
		id: 'article-cover',
		theme: theme('minimal-1', 'teal', 'slate', 'light'),
		content: {
			name: 'Post from Procida',
			title: 'Three days on an island with no straight streets',
			description: 'A pocket sketchbook from the Bay of Naples.',
			address: 'procida.example',
			avatar: img('preview/portrait.webp'),
			photos: [],
			tiles: [],
			links: [],
			article: { cover: img('preview/harbor.webp'), date: '2 Oct 2026' }
		}
	},
	{
		id: 'music',
		theme: theme('classic-1', 'pink', 'zinc', 'light', {
			designName: 'Bonbon',
			designFinish: { weight: 800, texture: 'glow', border: 2, shadow: 'block' },
			designPalette: {
				name: 'Bonbon',
				source: 'light',
				light: {
					paper: { r: 255, g: 225, b: 237 },
					card: { r: 255, g: 249, b: 249 },
					ink: { r: 75, g: 20, b: 81 },
					accent: { r: 255, g: 145, b: 196 },
					secondary: { r: 119, g: 70, b: 237 }
				}
			}
		}),
		content: {
			name: 'Lio Static',
			description: 'A pink sleeve, a release ticker and three late shows.',
			address: '@liostatic.example',
			avatar: img('preview/orbit.webp'),
			photos: [img('rumours.webp'), img('abbey-road.webp')],
			gridTiles: 5,
			tiles: [
				{ kind: 'photo', image: img('preview/orbit.webp') },
				{ kind: 'accent', text: 'New single out Friday' },
				{ kind: 'social', platform: 'spotify', color: '#1ED760' },
				{ kind: 'link', title: 'Tour dates', host: 'liostatic.example' },
				{ kind: 'social', platform: 'bandcamp', color: '#408294' }
			],
			links: [
				{ title: 'Tour dates', host: 'liostatic.example' },
				{ title: 'Spotify', host: 'spotify.com', platform: 'spotify' }
			]
		}
	},
	{
		id: 'studio',
		theme: theme('minimal-1', 'sky', 'slate', 'dark', { headingFont: serif }),
		content: {
			name: 'Halden Studio',
			description: 'A two-person studio for maps, signage and wayfinding.',
			address: 'halden.example',
			photos: [],
			tiles: [
				{ kind: 'text', text: 'We make places easier to read', heading: true },
				{
					kind: 'text',
					title: 'Harbour loop',
					text: 'A 9 km walking route, marked with 140 enamel signs.'
				},
				{
					kind: 'text',
					title: 'Campus north',
					text: 'One map system for 31 buildings and four entrances.'
				}
			],
			links: []
		}
	},
	{
		id: 'hero',
		theme: theme('classic-1', 'orange', 'stone', 'light', { headingFont: serif }),
		content: {
			name: 'North Wall',
			description: 'One courtyard house at two hours of the day.',
			address: 'northwall.example',
			hero: img('preview/architecture.webp'),
			photos: [img('preview/architecture.webp'), img('preview/detail.webp')],
			tiles: [],
			links: []
		}
	},
	{
		id: 'empty',
		theme: theme('classic-1', 'pink', 'stone'),
		content: {
			name: 'sam.bsky.social',
			address: '@sam.bsky.social',
			photos: [],
			tiles: [],
			links: []
		}
	},
	{
		id: 'long',
		theme: theme('mono-1', 'lime', 'neutral', 'dark'),
		content: {
			name: 'Bartholomew Featherstonehaugh-Ramírez',
			description:
				'Writing about programming languages, compilers, régime changes in old codebases, and why your build is slow. 🐢 Mostly Rust, sometimes Zig.',
			address: '@bartholomew.featherstonehaugh.example',
			avatar: img('preview/portrait.webp'),
			photos: [],
			tiles: [],
			links: []
		}
	}
];
