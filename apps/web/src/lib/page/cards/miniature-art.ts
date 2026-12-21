/** Code-owned line art only. Never pass an SVG or an address from a record to
 * a decoder. Drawings have no raster derivative on the image CDN: the app's
 * bundled originals can be matched by exact blob identity, others use a pen mark. */
import { bundledDrawing } from './image/drawings.ts';

/** Recolor local monochrome marks without duplicating attributes on multicolor logos. */
export function iconArt(svg: string | undefined, color: string) {
	return svg
		?.replaceAll('currentColor', color)
		.replace(/<svg\b(?![^>]*\sfill=)/, `<svg fill="${color}"`);
}

const pen = `<path d="M13 68 Q71 -17 47 44 T43 72 Q64 43 63 58 T87 51 M26 83 Q55 71 80 77" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>`;
const face = `<circle cx="50" cy="50" r="39" fill="none" stroke="currentColor" stroke-width="4"/><path d="M32 40L50 50 72 36" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>`;

// A deliberately schematic map symbol. No invented place labels, third-party
// tiles, or coordinates. Real snapshots are drawn instead when available.
function streets(wash: boolean) {
	return `<rect width="100" height="100" fill="${wash ? '#f2e5cf' : '#ebe8e3'}"/>
	<g transform="rotate(-14 50 50)">
	<path fill="${wash ? '#c8d1a2' : '#c4dfbc'}" d="M-10 5H30V46H-10ZM76 67H110V97H76Z"/>
	<path d="M-25 16H125M-25 30H125M-25 45H125M-25 60H125M-25 75H125M-25 90H125M15 -25V125M30 -25V125M45 -25V125M60 -25V125M75 -25V125M90 -25V125" fill="none" stroke="#fffdf8" stroke-width="1.7"/>
	<path d="M-10 82C38 82 48 10 110 24" stroke="${wash ? '#85bfc7' : '#84badd'}" stroke-width="8" fill="none"/>
	<path d="M-25 45H125M60 -25V125M0 5L110 113" fill="none" stroke="#fff" stroke-width="4"/>
	<path d="M-25 45H125M60 -25V125" stroke="#e9b879" stroke-width="1.6"/>
	</g>`;
}

// A sleeve symbol rather than a made-up album cover or waveform.
const disc = `<circle cx="50" cy="50" r="47" fill="#151518"/><g fill="none" stroke="#ffffff" stroke-opacity=".2" stroke-width=".6"><circle cx="50" cy="50" r="43"/><circle cx="50" cy="50" r="39"/><circle cx="50" cy="50" r="35"/><circle cx="50" cy="50" r="31"/></g><path fill="#fff" opacity=".1" d="M50 50L13 21Q26 4 47 3ZM50 50L87 79Q74 96 53 97Z"/><circle cx="50" cy="50" r="17" fill="currentColor"/><circle cx="50" cy="50" r="3" fill="#151518"/>`;
const play = `<path d="M28 14Q28 8 34 12L90 46Q96 50 90 54L34 88Q28 92 28 86Z" fill="currentColor"/>`;
export type Art = 'map' | 'wash' | 'analog' | 'drawing' | 'arrow' | 'disc' | 'play';
export function miniatureArt(art: Art, cid: string, light: boolean) {
	const color = light ? '#ffffff' : '#121212';
	if (art === 'arrow')
		return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24"><path d="M6 18L18 6M6 6H18V18" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
	if (art === 'drawing') {
		const original = bundledDrawing(cid);
		if (original)
			return original.replace('fill="#000"', `width="256" height="256" fill="${color}"`);
	}
	const body =
		art === 'map' || art === 'wash'
			? streets(art === 'wash')
			: { drawing: pen, analog: face, disc, play }[art];
	return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 100 100">${body.replaceAll('currentColor', color)}</svg>`;
}
