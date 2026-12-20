/** The only media reference in a static preview is an owner blob, never a URL. */
export const rasterCid = /^b[a-z2-7]{20,100}$/;
export function blobRef(value: unknown) {
	const blob = value as { $type?: unknown; ref?: { $link?: unknown }; mimeType?: unknown } | null;
	const cid = blob?.ref?.$link;
	if (blob?.$type !== 'blob' || typeof cid !== 'string' || !rasterCid.test(cid)) return;
	if (
		typeof blob.mimeType !== 'string' ||
		!/^image\/(png|jpeg|webp|gif|avif|heic|heif)$/.test(blob.mimeType)
	)
		return;
	return { cid };
}

/** Emoji have no glyphs in the card fonts; drop them instead of drawing boxes. */
export function clean(value: string | undefined, limit = 300): string {
	return Array.from(
		(value ?? '')
			.replace(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|\u{20E3}|[\u{1F3FB}-\u{1F3FF}]/gu, '')
			.replace(/[\p{Bidi_Control}]/gu, '')
			.replace(/[\p{Cc}\s]+/gu, ' ')
			.trim()
	)
		.slice(0, limit)
		.join('')
		.toWellFormed();
}

/** Markdown marks that would show as characters on the card. */
export function plain(value: string | undefined): string {
	return (value ?? '')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
		.replace(/(\*\*|__|\*|_|`|~~)(.+?)\1/g, '$2');
}
