import type { Map as MapLibreMap } from 'maplibre-gl';

// A named card already has a caption and a pin. Liberty's settlement labels
// sit underneath both at city zoom, particularly in a two-column phone grid.
// Keep street and landmark detail and leave the full map and picker alone.
export function hidePlaceLabels(map: MapLibreMap) {
	for (const layer of map.getStyle().layers) {
		if (
			layer.type === 'symbol' &&
			layer['source-layer'] === 'place' &&
			layer.layout?.['text-field']
		)
			map.setLayoutProperty(layer.id, 'visibility', 'none');
	}
}
