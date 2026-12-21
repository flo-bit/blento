import { isImageBlob } from '@atmo-dev/kit/page';
import { pinFrom, type Pin } from './location.ts';

// Like mapDefault, an optional app hint on the open node style. Never substitute
// an image for location content, or expose an uncredited image as a fallback.
export const snapshotField = 'style.mapSnapshot.media';
// One credited still (docs/homepage-preview-credits.md). This key describes
// the pixels, not the current starter: never regenerate it from a changed pin.
export const osaka = {
	key: '1:34.6525:135.5063:12:watercolor',
	src: '/home/preview/osaka.webp',
	cid: 'bafkreiaucqiojtloy5twe2vthcmksu67iltfoxoj5yvbpvvjuts4ldou2m'
} as const;
export type Camera = Pick<Pin, 'lat' | 'lon' | 'zoom'> & { watercolor: boolean };

export function cameraOf(data: Record<string, unknown>): Camera | undefined {
	const pin = pinFrom(data);
	if (pin)
		return { lat: pin.lat, lon: pin.lon, zoom: pin.zoom, watercolor: data.look === 'watercolor' };
}

// Pin, caption and credits are HTML. Settlement names are always suppressed on
// the poster, so changing a caption, theme color or link needs no new pixels.
export function cameraKey(camera: Camera) {
	return `1:${Number(camera.lat)}:${Number(camera.lon)}:${camera.zoom}:${camera.watercolor ? 'watercolor' : 'standard'}`;
}

export function snapshotHint(style: unknown) {
	return (style as { mapSnapshot?: { key?: unknown; media?: { image?: unknown } } })?.mapSnapshot;
}

export function snapshotOf(style: unknown, pending?: string) {
	const hint = snapshotHint(style);
	if (typeof hint?.key !== 'string') return;
	const image = hint.media?.image;
	if (
		isImageBlob(image) &&
		!('objectUrl' in image) &&
		image.size > 0 &&
		/^image\/(webp|jpeg|png)$/.test(image.mimeType) &&
		/^b[a-z2-7]{20,100}$/.test(image.ref.$link) &&
		(image.ref.$link !== osaka.cid || hint.key === osaka.key)
	)
		return { key: hint.key, image };
	// Only the homepage task points at a static file before adoption. Never
	// accept a URL from a record, even when it names the same file.
	if (
		pending?.startsWith('blob:') ||
		(hint.key === osaka.key &&
			pending?.endsWith(osaka.src) &&
			URL.canParse(pending) &&
			new URL(pending).pathname === osaka.src)
	)
		return { key: hint.key, image: pending };
}
