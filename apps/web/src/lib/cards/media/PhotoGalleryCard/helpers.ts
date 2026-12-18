// https://grain.social/profile/atproto.boston/gallery/3megtiuwqs62w
export function parseGrainGalleryUrl(url: string): { handle: string; rkey: string } | null {
	const match = url.match(/grain\.social\/profile\/([^/]+)\/gallery\/([A-Za-z0-9]+)/);
	if (!match) return null;
	return { handle: match[1], rkey: match[2] };
}
