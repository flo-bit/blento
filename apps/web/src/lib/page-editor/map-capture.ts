import { Map as MapLibreMap } from 'maplibre-gl';
import { atlasStyle, finishStyle } from '../page/cards/atlas/map-style.ts';
import type { Camera } from '../page/cards/atlas/snapshot.ts';

// A responsive card crops from the center. Render a generous CSS viewport at
// high density, not the narrow, sometimes very shallow phone picker viewport.
const width = 576;
const height = 448;

function complete(map: MapLibreMap, camera: Camera) {
	if (!map.loaded() || !map.areTilesLoaded()) return false;
	// MapLibre treats errored tiles as loaded and silently replaces a 404 with
	// a parent. Do not freeze those holes (or a style with no sources) forever.
	let count = 0;
	for (const source of Object.values(map.style.tileManagers)) {
		for (const id of source.getIds()) {
			if (source.getTileByID(id)?.state !== 'loaded') return false;
			count++;
		}
	}
	const center = map.project([Number(camera.lon), Number(camera.lat)]);
	return (
		count > 0 &&
		Math.abs(center.x - width / 2) < 0.5 &&
		Math.abs(center.y - height / 2) < 0.5 &&
		Math.abs(map.getZoom() - camera.zoom) < 0.001
	);
}

async function encode(canvas: HTMLCanvasElement) {
	if (canvas.width < width || canvas.height < height) return;
	const blob = await new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, 'image/webp', 0.92)
	);
	if (!blob?.size) return;
	// Check the actual encoded image, not a second synchronous GPU readback.
	// An empty WebGL drawing buffer or a featureless background isn't a map.
	const sample = document.createElement('canvas');
	sample.width = sample.height = 32;
	const context = sample.getContext('2d');
	if (!context) return;
	const bitmap = await createImageBitmap(blob);
	try {
		context.drawImage(bitmap, 0, 0, 32, 32);
	} finally {
		bitmap.close();
	}
	const pixels = context.getImageData(0, 0, 32, 32).data;
	let detail = 0;
	for (let i = 0; i < pixels.length; i += 4) {
		if (pixels[i + 3] < 250) return;
		if (
			Math.abs(pixels[i] - pixels[0]) +
				Math.abs(pixels[i + 1] - pixels[1]) +
				Math.abs(pixels[i + 2] - pixels[2]) >
			25
		)
			detail++;
	}
	if (detail >= 8) return blob;
}

/** One still, on a picker commit only. Never resize or change the visible map. */
export async function capture(camera: Camera, signal: AbortSignal) {
	if (signal.aborted) return;
	const container = document.createElement('div');
	container.inert = true;
	container.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${height}px;pointer-events:none`;
	document.body.append(container);
	let map: MapLibreMap | undefined;
	try {
		map = new MapLibreMap({
			container,
			style: atlasStyle(camera.watercolor),
			center: [Number(camera.lon), Number(camera.lat)],
			zoom: camera.zoom,
			pixelRatio: 2.5,
			interactive: false,
			attributionControl: false,
			trackResize: false,
			fadeDuration: 0,
			canvasContextAttributes: { preserveDrawingBuffer: true }
		});
		const atlas = map;
		const ready = await new Promise<boolean>((resolve) => {
			const fail = () => resolve(false);
			signal.addEventListener('abort', fail, { once: true });
			atlas.once('error', fail);
			atlas.once('webglcontextlost', fail);
			atlas.once('load', () => {
				try {
					finishStyle(atlas, camera.watercolor, true);
					// Wait through label relayout and a full pigment pass.
					atlas.once('idle', () => resolve(true));
					atlas.triggerRepaint();
				} catch {
					fail();
				}
			});
		});
		// toBlob takes its pixel copy synchronously. Release WebGL immediately,
		// even if the encoder never calls back.
		if (ready && complete(atlas, camera)) return encode(atlas.getCanvas());
	} finally {
		container.remove();
		map?.remove();
	}
}
