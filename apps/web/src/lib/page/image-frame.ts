import type { PageNode } from '@atmo-dev/kit/page';

// The original file and content.aspectRatio describe the source, not its framing.
// Keep the optional display hint on style: upload can replace both content and
// presentation, and switching to a List removes placement. Other readers can ignore it.
export const imageRatios = {
	original: 0,
	square: 1,
	landscape: 16 / 9,
	portrait: 4 / 5,
	banner: 3
};
export type ImageRatio = keyof typeof imageRatios;
export type ImageFrame = { ratio: ImageRatio; x: number; y: number; zoom: number };
export const centered = { x: 500, y: 500, zoom: 100 };
export const maxZoom = 400;

// x and y are thousandths of the overflow, zoom is a percentage. Never use
// record strings as CSS. Missing or invalid fields use the uncropped defaults.
export function readFrame(style: unknown): ImageFrame {
	const value = (style as { imageFrame?: Partial<ImageFrame> } | undefined)?.imageFrame;
	const valid = (n: unknown, min: number, max: number, fallback: number) =>
		typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
	return {
		ratio:
			typeof value?.ratio === 'string' && Object.hasOwn(imageRatios, value.ratio)
				? value.ratio
				: 'original',
		x: valid(value?.x, 0, 1000, centered.x),
		y: valid(value?.y, 0, 1000, centered.y),
		zoom: valid(value?.zoom, 100, maxZoom, centered.zoom)
	};
}

export function isCentered(frame: ImageFrame) {
	return frame.x === centered.x && frame.y === centered.y && frame.zoom === centered.zoom;
}

export function withFrame(node: PageNode, frame: ImageFrame): PageNode {
	const next = { ...node };
	const style: PageNode['style'] & { imageFrame?: ImageFrame } = { ...node.style };
	const imageFrame = readFrame({ imageFrame: frame });
	if (imageFrame.ratio === 'original' && isCentered(imageFrame)) delete style.imageFrame;
	else style.imageFrame = imageFrame;
	if (Object.keys(style).length) next.style = style;
	else delete next.style;
	return next;
}

// Using the same origin for cover and scale makes each edge reachable at any
// zoom without showing empty space, even when the responsive card changes shape.
export function frameStyle(frame?: ImageFrame) {
	if (!frame || isCentered(frame)) return undefined;
	return {
		'--crop-x': `${frame.x / 10}%`,
		'--crop-y': `${frame.y / 10}%`,
		'--crop-scale': frame.zoom / 100
	};
}

export function panFrame(
	frame: ImageFrame,
	aspect: number,
	width: number,
	height: number,
	dx: number,
	dy: number
): ImageFrame {
	const offset = (start: number, delta: number, overflow: number) =>
		overflow < 0.5
			? start
			: Math.round(Math.max(0, Math.min(1000, start - (1000 * delta) / overflow)));
	const scale = frame.zoom / 100;
	return {
		...frame,
		x: offset(frame.x, dx, Math.max(width, height * aspect) * scale - width),
		y: offset(frame.y, dy, Math.max(height, width / aspect) * scale - height)
	};
}
