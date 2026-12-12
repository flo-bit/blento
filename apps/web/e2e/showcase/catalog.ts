export const catalog = {
	tide: ['Ida Rook', 'Photography', 'A winter survey of the North Sea, told in five exposures.'],
	orbit: ['Lio Static', 'Music', 'A hot pink sleeve, a tour ticker and three late shows.'],
	kitchen: [
		'Nell’s kitchen',
		'Personal homepage',
		'Meet Pepper, borrow a recipe and visit the neighbors.'
	],
	garden: ['/sprout', 'Digital garden', 'Growing notes on small programs and recursive trees.'],
	court: ['North Wall', 'Architecture', 'One courtyard house at two hours of the day.'],
	port: ['Post from Procida', 'Travel journal', 'A pocket sketchbook from the Bay of Naples.'],
	cue: ['Pip', 'Software', 'A field recorder’s shortcut from long takes to clean cuts.'],
	modem: [
		'Kitty Dial-Up',
		'2000s homepage',
		'A rainbow modem, a button wall and a very small fan club.'
	],
	pear: ['PULP', 'Magazine', 'The fruit issue of a print journal about working with food.'],
	press: ['Held to light', 'Blog', 'A gardener’s cyanotypes and a live list with offline entries.']
} as const;
export type Site = keyof typeof catalog;
