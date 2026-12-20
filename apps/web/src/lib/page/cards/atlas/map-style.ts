import { setWorkerUrl, type Map as MapLibreMap, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import style from './watercolor.json';
import { WatercolorLayer } from './watercolor.ts';
import { hidePlaceLabels } from './card-labels.ts';

// A fresh worker URL per instance, including captures outside the picker.
export function atlasStyle(watercolor: boolean) {
	setWorkerUrl(workerUrl);
	return watercolor
		? (style as StyleSpecification)
		: 'https://tiles.openfreemap.org/styles/liberty';
}

export function finishStyle(map: MapLibreMap, watercolor: boolean, captioned: boolean) {
	if (captioned) hidePlaceLabels(map);
	if (watercolor)
		map.addLayer(new WatercolorLayer(), style.layers.find((layer) => layer.type === 'symbol')?.id);
}
