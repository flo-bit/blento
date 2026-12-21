export const origin = 'https://journal.example';
export const stories = [
	[
		'Where the land runs out',
		'A week on foot along the Atlantic coast, following the old paths between fishing villages.',
		'headland'
	],
	[
		'What the tide left behind',
		'A pocket guide to reading the shoreline at low water.',
		'shallows'
	],
	['Last ferry to the islands', 'On deck with the crews who keep the islands connected.', 'harbor'],
	['A letter from the winter studio', 'Why I put the camera away for a month.'],
	[
		'The long way home through the dunes and the salt marshes',
		'Walking by the light of a November moon.',
		'dunes'
	],
	['Postscript']
].map(([title, summary, photo], i) => ({
	title,
	summary,
	image: photo ? `${origin}/${photo}.webp` : undefined,
	link: `${origin}/story/${i}`,
	date: i === 5 ? undefined : `${i < 3 ? 2026 : 2025}-0${8 - i}-17T12:00:00Z`
}));
