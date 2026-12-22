/** Values in page CSS pixels. OG and Story scale these with the grid, not the type. */
export const pixels = (value: string) =>
	(parseFloat(value) || 0) * (value.endsWith('rem') ? 16 : 1);

export function miniFinish(input: {
	ink: string;
	secondary: string;
	outline: unknown;
	rule: unknown;
	texture: unknown;
	buttonRadius: string;
	labelRadius: string;
	labelBg: string;
	labelText: string;
	padding: string;
}) {
	return {
		stroke: input.outline === 'secondary' ? input.secondary : input.ink,
		opacity: input.outline === 'subtle' ? 0.14 : input.outline === 'muted' ? 0.32 : 1,
		shadowX: input.outline === 'secondary' ? 0 : 4,
		// The short leader and dimension ticks are paper marks, below media.
		marks: input.texture === 'grid' ? 'ticks' : input.rule === 'solid' ? 'leader' : undefined,
		buttonRadius: pixels(input.buttonRadius),
		labelRadius: pixels(input.labelRadius),
		labelBg: input.labelBg,
		labelText: input.labelText,
		padding: pixels(input.padding)
	};
}

export type MiniFinish = ReturnType<typeof miniFinish>;
