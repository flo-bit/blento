// Canvas color.ts, kept local until Kit exports the standalone picker.
/** Picker coordinates: hue in degrees, saturation/value in [0,1]. Colors stay sRGB hex. */
export interface HSV {
	h: number;
	s: number;
	v: number;
}
export const clampUnit = (n: number) => Math.max(0, Math.min(1, n));
export function parseHex(input: string): string | undefined {
	const match = /^#?([a-f\d]{3}|[a-f\d]{6})$/i.exec(input.trim());
	if (!match) return;
	const digits = match[1].toLowerCase();
	return (
		'#' +
		(digits.length === 3
			? digits
					.split('')
					.map((c) => c + c)
					.join('')
			: digits)
	);
}
export function fromHex(hex: string, previousHue = 215): HSV {
	const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
	const v = Math.max(r, g, b);
	const delta = v - Math.min(r, g, b);
	if (!delta) return { h: previousHue, s: 0, v };
	const sector = v === r ? (g - b) / delta : v === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
	return { h: (sector * 60 + 360) % 360, s: delta / v, v };
}
export function toHex({ h, s, v }: HSV) {
	const channel = (offset: number) => {
		const k = (offset + h / 60) % 6;
		const amount = v - v * s * clampUnit(Math.min(k, 4 - k));
		return Math.round(255 * amount)
			.toString(16)
			.padStart(2, '0');
	};
	return `#${channel(5)}${channel(3)}${channel(1)}`;
}
