/**
 * Legacy drawing cards (decision 56): the strokes are rendered once into an SVG image. The bytes
 * are deterministic, so the migration can store the blob reference (CID, type, size) before the
 * write step uploads exactly these bytes; the PDS then returns the same CID.
 */
import { sha256 } from '@noble/hashes/sha2';
import { getStroke } from 'perfect-freehand';

interface Stroke {
	points: [number, number, number][];
	size?: number;
}

/** Same options as Blento's draw card. */
const options = (size: number) => ({ size, thinning: 0.5, smoothing: 0.5, streamline: 0.5 });
const num = (value: number) => String(Math.round(value * 100) / 100);

function pathOf(outline: number[][]): string {
	if (!outline.length) return '';
	const parts: string[] = ['M', num(outline[0][0]), num(outline[0][1]), 'Q'];
	outline.forEach(([x0, y0], i) => {
		const [x1, y1] = outline[(i + 1) % outline.length];
		parts.push(num(x0), num(y0), num((x0 + x1) / 2), num((y0 + y1) / 2));
	});
	parts.push('Z');
	return parts.join(' ');
}

/** Black strokes on a transparent background; `presentation#image.invertInDark` makes them white. */
export function drawingSvg(strokesJson: string | undefined, viewBox: string | undefined): string {
	let strokes: Stroke[] = [];
	try {
		const parsed = JSON.parse(strokesJson ?? '[]');
		if (Array.isArray(parsed)) strokes = parsed;
	} catch {
		// An unreadable drawing renders empty.
	}
	const box = /^-?\d+(\.\d+)? -?\d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)?$/.test(viewBox ?? '')
		? viewBox!
		: '0 0 100 100';
	const paths = strokes
		.filter((stroke) => Array.isArray(stroke?.points))
		.map((stroke) => pathOf(getStroke(stroke.points, options(stroke.size ?? 3))))
		.filter(Boolean)
		.map((d) => `<path d="${d}"/>`)
		.join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" fill="#000">${paths}</svg>`;
}

/** CIDv1, raw codec, sha-256, base32: what a PDS returns for an uploaded blob. */
export function blobCid(bytes: Uint8Array): string {
	const digest = sha256(bytes);
	const all = new Uint8Array(4 + digest.length);
	all.set([1, 0x55, 0x12, 0x20]);
	all.set(digest, 4);
	const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
	let out = 'b';
	let buffer = 0;
	let bits = 0;
	for (const byte of all) {
		buffer = (buffer << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			out += alphabet[(buffer >> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) out += alphabet[(buffer << (5 - bits)) & 31];
	return out;
}

/** The SVG of a drawing and the blob reference it will have once uploaded. */
export function drawingBlob(strokesJson: string | undefined, viewBox: string | undefined) {
	const svg = drawingSvg(strokesJson, viewBox);
	const bytes = new TextEncoder().encode(svg);
	const [, , width, height] = /viewBox="([^"]+)"/.exec(svg)![1].split(' ').map(Number);
	return {
		svg,
		blob: {
			$type: 'blob' as const,
			ref: { $link: blobCid(bytes) },
			mimeType: 'image/svg+xml',
			size: bytes.length
		},
		aspectRatio: { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) }
	};
}
