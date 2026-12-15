// Stable style.look values. The previous Filled, Outline and Minimal variants still use ButtonLabel.
export const buttonLooks = {
	classic: 'Classic',
	pill: 'Pill',
	hairline: 'Hairline',
	soft: 'Soft',
	underline: 'Underline',
	editorial: 'Editorial',
	marker: 'Marker',
	brackets: 'Brackets',
	index: 'Index',
	'arrow-row': 'Arrow row',
	split: 'Split',
	billboard: 'Billboard',
	keycap: 'Keycap',
	sticker: 'Sticker',
	ticket: 'Ticket',
	satin: 'Satin',
	orbit: 'Orbit',
	stamp: 'Stamp'
} as const;
export type ButtonLook = keyof typeof buttonLooks;
export function buttonLook(value: unknown): ButtonLook | undefined {
	return typeof value === 'string' && Object.hasOwn(buttonLooks, value)
		? (value as ButtonLook)
		: undefined;
}
