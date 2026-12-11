/**
 * What `copyOwnBlob` uploads for a blob that is already in the owner's repository. Pure.
 *
 * `image` (the `reuploadBlob` task): the blob was stored under a type that is not an image, in
 * practice an SVG as `application/xml`. A PDS keeps the first type it saw for a CID, so the same
 * bytes uploaded again stay `application/xml`: an SVG gets a trailing newline, which gives it a
 * new CID, and is uploaded as `image/svg+xml`. A raster image goes up under its real type. The
 * type always comes from the bytes, never from what the record claimed.
 *
 * `video` (the `copyVideo` task): the bytes as they are, under the type they have.
 */
import { isSafeSvg } from '@atmo-dev/kit/page';
import type { Bytes, CopyRefusal } from '@atmo-dev/kit/page-editor/core';

/**
 * The most `copyOwnBlob` reads. The copy is held in the Worker's memory (128 MB) about twice
 * while it is read and uploaded, so a video stops well below the lexicon's 100 MB.
 */
export const COPY_LIMIT = { image: 10_000_000, video: 40_000_000 } as const;

const starts = (bytes: Uint8Array, magic: number[], offset = 0) =>
	magic.every((value, index) => bytes[offset + index] === value);

function rasterType(bytes: Uint8Array): string | undefined {
	if (starts(bytes, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
	if (starts(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
	if (starts(bytes, [0x47, 0x49, 0x46, 0x38])) return 'image/gif';
	if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
		return 'image/webp';
	}
	return undefined;
}

function videoType(bytes: Uint8Array): string | undefined {
	// ISO base media (MP4, MOV): a box named `ftyp` first.
	if (starts(bytes, [0x66, 0x74, 0x79, 0x70], 4)) return 'video/mp4';
	if (starts(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return 'video/webm';
	return undefined;
}

export function prepareCopy(
	bytes: Uint8Array,
	as: 'image' | 'video'
): Bytes | { refused: CopyRefusal } {
	if (bytes.length === 0) return { refused: 'missing' };
	if (bytes.length > COPY_LIMIT[as]) return { refused: 'tooLarge' };
	if (as === 'video') {
		const mimeType = videoType(bytes);
		return mimeType ? { bytes, mimeType } : { refused: 'unsupported' };
	}
	const raster = rasterType(bytes);
	if (raster) return { bytes, mimeType: raster };
	let text: string;
	try {
		text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return { refused: 'unsupported' };
	}
	if (!/<svg[\s>]/i.test(text)) return { refused: 'unsupported' };
	if (!isSafeSvg(text)) return { refused: 'unsafe' };
	const out = new Uint8Array(bytes.length + 1);
	out.set(bytes);
	out[bytes.length] = 0x0a;
	return { bytes: out, mimeType: 'image/svg+xml' };
}
