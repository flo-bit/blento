import { isImageBlob } from '@atmo-dev/kit/page';
import { pinFrom, type Pin } from './location.ts';

// Like mapDefault, an optional app hint on the open node style. Never substitute
// an image for location content, or expose an uncredited image as a fallback.
export const snapshotField = 'style.mapSnapshot.media';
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

export function snapshotOf(style: unknown, pending?: string) {
	const hint = (style as { mapSnapshot?: { key?: unknown; media?: { image?: unknown } } })
		?.mapSnapshot;
	if (typeof hint?.key !== 'string') return;
	const image = hint.media?.image;
	if (
		isImageBlob(image) &&
		!('objectUrl' in image) &&
		image.size > 0 &&
		/^image\/(webp|jpeg|png)$/.test(image.mimeType) &&
		/^b[a-z2-7]{20,100}$/.test(image.ref.$link)
	)
		return { key: hint.key, image };
	if (pending?.startsWith('blob:')) return { key: hint.key, image: pending };
}
