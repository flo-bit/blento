/** Colour maths: sRGB ↔ OKLCH (Björn Ottosson's OKLab), WCAG contrast, alpha compositing. */
export interface Rgb {
	r: number;
	g: number;
	b: number;
}

/** Lightness 0–1, chroma, hue in degrees. */
export interface Oklch {
	l: number;
	c: number;
	h: number;
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Linear sRGB channels (may be out of 0–1 when the colour is outside the sRGB gamut). */
function oklchToLinear({ l, c, h }: Oklch): [number, number, number] {
	const a = c * Math.cos((h * Math.PI) / 180);
	const b = c * Math.sin((h * Math.PI) / 180);
	const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
		-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
		-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_
	];
}

export function inGamut(color: Oklch, epsilon = 1e-4): boolean {
	return oklchToLinear(color).every((v) => v >= -epsilon && v <= 1 + epsilon);
}

/** The colour as sRGB 0–255 floats, channels clipped to the gamut. */
export function oklchToRgb(color: Oklch): Rgb {
	const [r, g, b] = oklchToLinear(color).map((v) => toGamma(Math.min(1, Math.max(0, v))) * 255);
	return { r, g, b };
}

export function rgbToOklch({ r, g, b }: Rgb): Oklch {
	const [lr, lg, lb] = [r, g, b].map((v) => toLinear(v / 255));
	const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
	const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
	const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
	const l = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
	const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
	const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
	const c = Math.hypot(a, bb);
	const h = c < 1e-6 ? 0 : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
	return { l, c, h };
}

/** Lowers the chroma (lightness and hue kept) until the colour fits sRGB. */
export function fitGamut(color: Oklch): Oklch {
	if (inGamut(color)) return color;
	let low = 0;
	let high = color.c;
	for (let i = 0; i < 24; i++) {
		const mid = (low + high) / 2;
		if (inGamut({ ...color, c: mid })) low = mid;
		else high = mid;
	}
	return { ...color, c: low };
}

/** Parses the `oklch(63.7% 0.237 25.331)` form used by the palettes (`none` is a hue of 0). */
export function parseOklch(css: string): Oklch {
	const match = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+|none)\s*\)$/.exec(css);
	if (!match) throw new Error(`Not an oklch() colour: ${css}`);
	return {
		l: Number(match[1]) / (match[2] ? 100 : 1),
		c: Number(match[3]),
		h: match[4] === 'none' ? 0 : Number(match[4])
	};
}

const round = (value: number, digits: number) => Number(value.toFixed(digits));

export function formatOklch({ l, c, h }: Oklch): string {
	return `oklch(${round(l * 100, 2)}% ${round(c, 4)} ${round(h, 2)})`;
}

/** Distance in OKLab; about 0.02 is a just noticeable difference. */
export function deltaE(x: Oklch, y: Oklch): number {
	const rad = Math.PI / 180;
	return Math.hypot(
		x.l - y.l,
		x.c * Math.cos(x.h * rad) - y.c * Math.cos(y.h * rad),
		x.c * Math.sin(x.h * rad) - y.c * Math.sin(y.h * rad)
	);
}

export function luminance({ r, g, b }: Rgb): number {
	return 0.2126 * toLinear(r / 255) + 0.7152 * toLinear(g / 255) + 0.0722 * toLinear(b / 255);
}

/** WCAG 2 contrast ratio of two opaque colours, 1–21. */
export function contrast(x: Rgb, y: Rgb): number {
	const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
	return (hi + 0.05) / (lo + 0.05);
}

/** `top` with opacity `alpha` over the opaque `bottom`, in sRGB. */
export function composite(top: Rgb, alpha: number, bottom: Rgb): Rgb {
	const mix = (t: number, u: number) => t * alpha + u * (1 - alpha);
	return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b) };
}
